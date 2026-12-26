// Hardwood Rise — HR.Tweeter (v29, Shine): TWEETER, the league's social media app.
// Every post is written from something that really happened in the career's league: the night's box scores, the front
// office's transaction log, the awards, the standings, the Dynamite desk's picks and running jokes, your relationships
// and your contract talks. Nothing is invented as fact: official accounts only post what the log says, and rumors are
// marked as rumors and settled later against what actually happened (some insiders are right, some are not).
// Plain JS, no DOM: also require()-able in Node. tweeterui.js draws the app; this file only writes and remembers posts
// (`st.tw`, saved with the career). Built from the parts in `tweeter-src/` (`sh tweeter-src/build.sh`).
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined';
  if (isBrowser) window.HR = window.HR || {};
  var nodeMods = {};
  function mod(name, file) {
    if (isBrowser) return (window.HR && window.HR[name]) || null;
    if (!(name in nodeMods)) { try { nodeMods[name] = require(file); } catch (e) { nodeMods[name] = null; } }
    return nodeMods[name];
  }
  function SimM() { return mod('Sim', './sim.js'); }
  function FOM() { var S = SimM(); return (S && S.FO) || mod('FO', './frontoffice.js'); }
  function findAnyP(st, id) { var S = SimM(); if (!S || id == null || id === "me") return null; return S.findAny ? S.findAny(st, id) : S.findPlayer(st, id); }
  // v37: players who retired (or left for overseas) are kept by hall.js, so their accounts never disappear
  function findRetP(st, id) { var S = SimM(); if (!S || id == null || id === 'me' || !S.findRetired) return null; return S.findRetired(st, id); }
  function HallM() { return mod('Hall', './hall.js'); }
  function DynM() { return mod('Dynamite', './dynamite.js'); }
  function CoachM() { return mod('Coach', './coach.js'); }

  // ------------------------------------------------------------------ small tools
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function u01(s) { return (hash(s) % 100000) / 100000; }
  function mkRng(seed) {
    var x = (seed >>> 0) || 1;
    var f = function () { x = (x + 0x6D2B79F5) >>> 0; var t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return {
      f: f,
      int: function (a, b) { return a + Math.floor(f() * (b - a + 1)); },
      pick: function (a) { return a[Math.floor(f() * a.length)]; },
      chance: function (p) { return f() < p; },
      shuffle: function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(f() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    };
  }
  function fill(tpl, map) {
    return String(tpl).replace(/\{(\w+)\}/g, function (all, k) { return map && map[k] != null ? map[k] : all; });
  }
  function cap1(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function sur(n) { var p = String(n || '').split(' '); return p[p.length - 1]; }
  function first(n) { return String(n || '').split(' ')[0]; }
  function ord(n) { var v = n % 100, s = (v >= 11 && v <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); return n + s; }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function pct(m, a) { return a ? Math.round(m / a * 1000) / 10 : 0; }
  function money(k) { k = +k || 0; var m = k / 1000; return '$' + (m >= 100 ? Math.round(m) : m >= 10 ? Math.round(m * 10) / 10 : Math.round(m * 100) / 100) + 'M'; }
  function bigNum(n) { n = Math.round(+n || 0); return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n); }
  function clean(s) { return String(s || '').replace(/[^A-Za-z0-9]/g, ''); }
  function copy(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  var NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  function numW(n) { return n >= 0 && n <= 12 ? NUMW[n] : String(n); }
  function posWord(p) { return { PG: 'point guard', SG: 'shooting guard', SF: 'wing', PF: 'power forward', C: 'center' }[p] || 'player'; }

  // ------------------------------------------------------------------ the calendar
  // The game has no dates of its own except draft night (June 26). Tweeter gives the season one, so timestamps read like a
  // real feed: season 1 tips off in October 2027 (the 2027 draft class), a game about every week until April, 
  // playoff rounds in late April, May and June, the draft on June 26, free agency on July 1-5, then a quiet summer.
  // Time is counted in minutes from January 1, 2026.
  var DAY = 1440, D0 = Date.UTC(2026, 0, 1) / 60000;
  function T(y, m, d, h, mi) { return Date.UTC(y, m - 1, d) / 60000 - D0 + (h || 0) * 60 + (mi || 0); }
  function yearOf(s) { return 2026 + s; }
  // v64: the playoff round, as a team account writes it
  function poLab(st) { var r = st && st.playoff ? st.playoff.round : 1; return r === 0 ? 'PLAY-IN' : r === 4 ? 'THE FINALS' : r === 3 ? 'CONFERENCE FINALS' : r === 2 ? 'CONFERENCE SEMIFINALS' : 'FIRST ROUND'; }
  function poStakes(X, a, b) {   // X = nextGame().series from your side; a = you, b = them (team names)
    if (!X) return 'Win or go home.';
    if (X.need === 1) return X.pi === '78' ? 'Winner is the 7 seed.' : X.pi === '910' ? 'Loser goes home.' : 'Winner gets the 8 seed. Loser goes home.';
    if (X.us === X.them) return X.us ? (X.us === 3 ? 'Game 7. Win or go home.' : 'Series tied ' + X.us + '-' + X.them + '.') : 'Game 1.';
    return (X.us > X.them ? a : b) + ' lead the series ' + Math.max(X.us, X.them) + '-' + Math.min(X.us, X.them) + '.';
  }
  function regN(st) { var S = SimM(); return S && S.regGames ? S.regGames(st) : 82; }
  function pace(st) { var S = SimM(); return S && S.seasonPace ? S.seasonPace(st) : 1; }   // v74: per-game effects on an 82-game season
  // late October to mid-April: a game every other day or so (v74: 82 of them in 170 days). A season stretched part-way
  // (sim.js stretchSeason) keeps the dates of the games already played and fits the rest in behind them
  function gameTime(s, week, st) {
    var y = yearOf(s), n = regN(st), z = st && st.sched0 && st.sched0.s === s ? st.sched0 : null, d;
    if (week <= n) {
      if (z && week <= z.k) d = (week - 1) * (170 / Math.max(1, z.n - 1));
      else if (z) { var d0 = (z.k - 1) * (170 / Math.max(1, z.n - 1)); d = d0 + (week - z.k) * (170 - d0) / Math.max(1, n - z.k); }
      else d = (week - 1) * (170 / Math.max(1, n - 1));
      return T(y, 10, 21) + Math.round(d) * DAY + 19 * 60 + 30;
    }
    // v64: the play-in in mid-April, then best-of-7 rounds every other day or so into mid-June
    return T(y + 1, 4, 14) + Math.round((week - n) * 2.2) * DAY + 20 * 60;
  }
  function offTime(s, stage, day) {   // the summer after season s
    var y = yearOf(s) + 1;
    if (stage === 'review') return T(y, 6, 22, 10);
    if (stage === 'draft') return T(y, 6, 26, 19);
    if (stage === 'trade') return T(y, 6, 28, 12);
    if (stage === 'fa') return T(y, 7, clamp(day || 1, 1, 9), 9);
    if (stage === 'summer') return T(y, 8, 12, 11);
    return T(y, 9, 20, 10);   // camp
  }
  function seasonStart(s) { return T(yearOf(s), 10, 20, 9); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dateOf(at) { var d = new Date((at + D0) * 60000); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; }
  function ago(at, now) {
    var d = Math.max(0, now - at);
    if (d < 1) return 'now';
    if (d < 60) return Math.round(d) + 'm';
    if (d < DAY) return Math.floor(d / 60) + 'h';
    if (d < 7 * DAY) return Math.floor(d / DAY) + 'd';
    var x = dateOf(at), n = dateOf(now);
    return MON[x.m] + ' ' + x.d + (x.y !== n.y ? ', ' + x.y : '');
  }
  function stamp(at) {
    var x = dateOf(at), h = x.h % 12 || 12;
    return h + ':' + (x.mi < 10 ? '0' : '') + x.mi + (x.h < 12 ? ' AM' : ' PM') + ' · ' + MON[x.m] + ' ' + x.d + ', ' + x.y;
  }

  // ------------------------------------------------------------------ the cast
  // Fixed accounts (the same in every career, so they stay the same people season after season). `cred` is how often a
  // rumor from that account turns out to be right (it is used when the account picks what to report, never shown as a number).
  // av: how the app draws the profile picture. tier: how the post looks (official / media / analyst / fan / meme / rumor).
  var CAST = {
    league: { name: 'Hardwood League', handle: 'HardwoodLeague', tier: 'official', ver: 'gold', fol: 18400000, av: { k: 'league' },
      bio: 'The official account of the Hardwood League. Transactions, awards and announcements.', color: '#ffd23f' },
    dyn: { name: 'DYNAMITE OFFICIAL', handle: 'DynamiteHTV', tier: 'official', ver: 'gold', fol: 6100000, av: { k: 'dyn' },
      bio: 'Tip-Off Edition before your game. The Fallout after it. Tone, Deacon, Tripp and Duke. Nightly on HTV.', color: '#ff4a3d' },
    htv: { name: 'HTV Sports', handle: 'HTVSports', tier: 'media', ver: 'blue', fol: 9800000, av: { k: 'mono', t: 'HTV', c1: '#e3262e', c2: '#ffffff' },
      bio: 'Home of DYNAMITE. Every game, every highlight, every argument.', color: '#e3262e' },
    wire: { name: 'The Hardwood Wire', handle: 'HardwoodWire', tier: 'media', ver: 'blue', fol: 2200000, av: { k: 'mono', t: 'W', c1: '#14122b', c2: '#f4f1ff' },
      bio: 'Scores, transactions and numbers. No takes. Just the wire.', color: '#9d97c9' },
    kaplan: { name: 'Wes Kaplan', handle: 'WesKaplan', tier: 'insider', ver: 'blue', fol: 4700000, cred: 0.86, av: { k: 'face', seed: 41, kit: '#2a2650' },
      bio: 'League Insider, HTV Sports. If I post it, I checked it twice.', color: '#2ec4b6', title: 'LEAGUE INSIDER' },
    okafor: { name: 'Nia Okafor', handle: 'NiaOkafor', tier: 'insider', ver: 'blue', fol: 1900000, cred: 0.74, av: { k: 'face', seed: 77, kit: '#7a3e9d', fem: 1 },
      bio: 'National reporter, HTV Sports. Locker rooms, front offices, the stuff between the box scores.', color: '#c77dff', title: 'NATIONAL REPORTER' },
    leaks: { name: 'Courtside Leaks', handle: 'CourtsideLeaks', tier: 'rumor', ver: null, fol: 880000, cred: 0.3, av: { k: 'mono', t: '🚨', c1: '#ff2bd6', c2: '#ffffff' },
      bio: 'Breaking news before it breaks. (Not affiliated with the league.)', color: '#ff2bd6' },
    intel: { name: 'HoopIntel 24/7', handle: 'HoopIntel247', tier: 'rumor', ver: null, fol: 410000, cred: 0.24, av: { k: 'mono', t: '24/7', c1: '#ff9f1c', c2: '#14122b' },
      bio: 'Aggregating the aggregators. Per reports.', color: '#ff9f1c' },
    tmt: { name: 'Trade Machine Tony', handle: 'TradeMachineTony', tier: 'fan', ver: null, fol: 23000, cred: 0.08, av: { k: 'face', seed: 905, kit: '#3a86ff' },
      bio: 'I make trades on the machine so your GM doesn\'t have to. (Your GM should.)', color: '#3a86ff' },
    deac: { name: 'Deacon Shaw', handle: 'DeaconShaw', tier: 'analyst', ver: 'blue', fol: 3400000, av: { k: 'host', w: 'deac', mood: 'flat' }, host: 'deac',
      bio: 'The Final Word. DYNAMITE on HTV. I watch the games. All of them.', color: '#ff4a3d', title: 'DYNAMITE · HTV' },
    tone: { name: 'Big Tone', handle: 'BigTone', tier: 'analyst', ver: 'blue', fol: 7900000, av: { k: 'host', w: 'tone', mood: 'smile' }, host: 'tone',
      bio: '4x champ 💍💍💍💍 DYNAMITE on HTV. Unc still got it. Kids\' menu takes get blocked.', color: '#8f5bff', title: 'DYNAMITE · HTV' },
    tripp: { name: 'Tripp Langley', handle: 'TrippTakes', tier: 'analyst', ver: 'blue', fol: 2600000, av: { k: 'host', w: 'tripp', mood: 'smirk' }, host: 'tripp',
      bio: 'the contrarian. DYNAMITE on HTV. never played. never needed to', color: '#2ec4b6', title: 'DYNAMITE · HTV' },
    duke: { name: 'Duke Pruitt', handle: 'DukePruittHOF', tier: 'analyst', ver: 'blue', fol: 5200000, av: { k: 'host', w: 'duke', mood: 'open' }, host: 'duke',
      bio: 'Hall of Famer. DYNAMITE on HTV. Pitmaster (amateur). Lock it in the vault!', color: '#ffb02e', title: 'DYNAMITE · HTV' },
    eli: { name: 'Eli Brandt', handle: 'TrueShootingEli', tier: 'analyst', ver: 'blue', fol: 310000, av: { k: 'face', seed: 1203, kit: '#2ec4b6' },
      bio: 'Numbers person. Per-100, true shooting, sample sizes. 📊 Your eye test is a small sample.', color: '#5ee08a', title: 'STATS' },
    dorsey: { name: 'Marcus Dorsey', handle: 'BigCatDorsey', tier: 'analyst', ver: 'blue', fol: 640000, av: { k: 'face', seed: 3301, kit: '#5a3a1a', older: 1 },
      bio: '14 seasons, 3 teams, 0 days off. Former player. Grown-man basketball only.', color: '#d9893b', title: 'FORMER PLAYER' },
    steele: { name: 'Jaxon Steele', handle: 'SteeleTakes', tier: 'analyst', ver: 'blue', fol: 1300000, av: { k: 'face', seed: 2717, kit: '#ff5a4e' },
      bio: 'RANKINGS. DEBATES. RECEIPTS (selective). Host of STEELE CAGE.', color: '#ff5a4e', title: 'HOT TAKES' },
    rae: { name: 'Rae Whitfield', handle: 'RaeOnFilm', tier: 'analyst', ver: 'blue', fol: 220000, av: { k: 'face', seed: 5153, kit: '#1d3fa8', fem: 1 },
      bio: 'Former video coordinator. Film room threads 🎥 Watch the weak side.', color: '#7fdbff', title: 'FILM ROOM' },
    larry: { name: 'Lock City Larry', handle: 'LockCityLarry', tier: 'fan', ver: null, fol: 96000, av: { k: 'face', seed: 818, kit: '#1f9e6e' },
      bio: 'One lock a night. Receipts posted, win or lose. Not financial advice. Barely sports advice.', color: '#1f9e6e', title: 'PICKS' },
    maven: { name: 'Mock Draft Maven', handle: 'MockDraftMaven', tier: 'analyst', ver: null, fol: 140000, av: { k: 'face', seed: 6620, kit: '#4b1d8f', fem: 1 },
      bio: 'Draft grades the second the card is turned in. Prospects are people, but also grades.', color: '#b48cff', title: 'DRAFT' },
    memes: { name: 'Hardwood Memes', handle: 'HardwoodMemes', tier: 'meme', ver: null, fol: 2400000, av: { k: 'mono', t: '😂', c1: '#ffd23f', c2: '#14122b' },
      bio: 'we post what the league deserves', color: '#ffd23f' },
    // v31: the three shoe brands (Shine)
    swish: { name: 'Swish', handle: 'Swish', tier: 'official', ver: 'gold', fol: 21000000, av: { k: 'mono', t: 'S', c1: '#6a2bb8', c2: '#ffd23f' },
      bio: 'Be Seen. ✨ Chief Hype Officer: Chip Montclair. If you have to ask how much, you\'re not ready.', color: '#b26bff' },
    vest: { name: 'The Vest', handle: 'TheVest', tier: 'official', ver: 'gold', fol: 8700000, av: { k: 'mono', t: 'V', c1: '#17223f', c2: '#c3cad8' },
      bio: 'Wear the Work. Performance footwear. CEO: Victor Kessler.', color: '#c3cad8' },
    boxis: { name: 'Boxi\'s', handle: 'BoxisSince1964', tier: 'official', ver: 'gold', fol: 3100000, av: { k: 'mono', t: 'B', c1: '#5fa8ee', c2: '#ffffff' },
      bio: 'Still lacing up since 1964. 💙 Family owned. Ray says hi.', color: '#5fa8ee' },
    bench: { name: 'Bench Mob', handle: 'BenchMobPosts', tier: 'meme', ver: null, fol: 1100000, av: { k: 'mono', t: 'BM', c1: '#2a9d8f', c2: '#ffffff' },
      bio: 'towel-waving specialists. text memes only, we can\'t afford photoshop', color: '#2a9d8f' },
    brick: { name: 'Brick City', handle: 'BrickCityHoops', tier: 'meme', ver: null, fol: 690000, av: { k: 'mono', t: '🧱', c1: '#b8432f', c2: '#ffffff' },
      bio: 'Documenting every brick laid in this league since day one.', color: '#b8432f' },
    lp: { name: 'League Pass Lifer', handle: 'LeaguePassLifer', tier: 'fan', ver: null, fol: 8800, av: { k: 'face', seed: 4440, kit: '#3d3870' },
      bio: 'I watch the 11 PM game nobody else watches. Neutral. Tired.', color: '#9d97c9' },
    ryan: { name: 'Rankings Ryan', handle: 'RyanRanksThings', tier: 'fan', ver: null, fol: 5300, av: { k: 'face', seed: 7702, kit: '#e76f51' },
      bio: 'Top 10s, top 5s, top 3s. Fight me in the replies.', color: '#e76f51' },
    // Dynamite's v27 fan-photo posters: they really did post those pictures, and they're still around
    gary: { name: 'Gary', handle: 'courtside_gary', tier: 'fan', ver: null, fol: 1900, av: { k: 'face', seed: 1001, kit: '#4f8a36' }, bio: 'zoo membership, season tickets (upper deck), good vibes', color: '#64a043' },
    linda: { name: 'Linda', handle: 'buckets_by_linda', tier: 'fan', ver: null, fol: 2400, av: { k: 'face', seed: 1002, kit: '#2f7bff', fem: 1 }, bio: 'mom of 3. grocery store sightings. ball is life', color: '#2f7bff' },
    dan: { name: 'Dan', handle: 'dogpark_dan', tier: 'fan', ver: null, fol: 1300, av: { k: 'face', seed: 1003, kit: '#a0703c' }, bio: 'dog dad. park regular. I have seen things', color: '#e0b27a' },
    sharon: { name: 'Sharon', handle: 'downtown_sharon', tier: 'fan', ver: null, fol: 1600, av: { k: 'face', seed: 1004, kit: '#8a6aa8', fem: 1 }, bio: 'downtown every day. statues have rights', color: '#8a6aa8' },
    // v46 (Shine, "add a bunch more celebritys on tweeter"): the gossip pages and the famous men of the world (all invented).
    // The women are HR.Love's Findr cast, as 'c:<id>' accounts (see acct).
    tea: { name: 'The Tea Kettle ☕', handle: 'TeaKettleDaily', tier: 'media', ver: 'blue', fol: 3400000, av: { k: 'mono', t: 'TEA', c1: '#e86aa8', c2: '#ffffff' }, bio: 'Celebrity news, sightings and receipts. If it\'s hot, we\'re pouring it. DMs open.', color: '#e86aa8', title: 'GOSSIP' },
    starwatch: { name: 'StarWatch Live', handle: 'StarWatchLive', tier: 'media', ver: 'blue', fol: 5100000, av: { k: 'mono', t: 'SW', c1: '#ffd23f', c2: '#14122b' }, bio: 'Who\'s dating who, who\'s fighting who, who wore it best. Updated hourly.', color: '#ffd23f', title: 'GOSSIP' },
    rhett: { name: 'Rhett Calloway', handle: 'RhettCalloway', tier: 'celeb', ver: 'blue', fol: 21000000, av: { k: 'face', seed: 5101, kit: '#1a1a24' }, bio: 'Actor. Currently filming somewhere cold. Starlight Award winner (they let anyone win).', color: '#c8a040', title: 'MOVIE STAR' },
    jaxon: { name: 'Jaxon Reign', handle: 'JaxonReign', tier: 'celeb', ver: 'blue', fol: 14000000, av: { k: 'face', seed: 5203, kit: '#6a3a8a' }, bio: 'Singer. Songwriter. Overthinker. New album out now.', color: '#c77dff', title: 'R&B SINGER' },
    monarch: { name: 'KING MONARCH 👑', handle: 'KingMonarch', tier: 'celeb', ver: 'blue', fol: 30000000, av: { k: 'face', seed: 5307, kit: '#c8a040' }, bio: 'Rapper. Courtside every night I\'m in town. The throne is mine.', color: '#ffd23f', title: 'RAPPER' },
    mateo: { name: 'Mateo Sol', handle: 'MateoSol', tier: 'celeb', ver: 'blue', fol: 26000000, av: { k: 'face', seed: 5409, kit: '#e85a2a' }, bio: 'Música, playa, familia. World tour 🌴', color: '#e85a2a', title: 'SINGER' },
    luca: { name: 'Luca Ferraro', handle: 'LucaFerraro', tier: 'celeb', ver: 'blue', fol: 8200000, av: { k: 'face', seed: 5511, kit: '#d83a2a' }, bio: 'Racing driver. Fast car, slow mornings. 🏎️', color: '#d83a2a', title: 'RACING DRIVER' },
    theo: { name: 'Theo Ashgrove', handle: 'TheoAshgrove', tier: 'celeb', ver: 'blue', fol: 6400000, av: { k: 'face', seed: 5613, kit: '#3a6ab0' }, bio: 'Founder. Rockets, batteries, a podcast nobody asked for.', color: '#3a6ab0', title: 'TECH BILLIONAIRE' },
    // v87 the room over the laundromat (songs.js)
    laz: { name: 'Laz Boone', handle: 'LazOverTheLaundry', tier: 'media', ver: null, fol: 4100, av: { k: 'face', seed: 5717, kit: '#5a4632' }, bio: 'producer. I also fix the dryers.', color: '#e8902a' },
    wren: { name: 'Wren 🧺', handle: 'WrenFoldsStuff', tier: 'fan', ver: null, fol: 2300, av: { k: 'face', seed: 5819, kit: '#2ec4b6', fem: 1 }, bio: 'i fold. i sing. sometimes both. spin cycle, open 24 hrs', color: '#2ec4b6' }
  };
  // recurring fans: one per personality, each given a team the first time Tweeter opens in a career (kept forever)
  var FANS = {
    opt: { name: 'Tasha ✨', h: '{Name}Believer', bio: 'The {Name} are winning it all. Every year. Since 2009.', seed: 11, fem: 1 },
    panic: { name: 'Pete', h: 'PanicPete{Abbr}', bio: '{Name} fan. Blood pressure: also a {Name} fan.', seed: 12 },
    gripe: { name: 'Never Satisfied Neil', h: 'Neil{Abbr}', bio: 'We won by 30. Should have been 40. {Name} fan, unfortunately.', seed: 13 },
    ruth: { name: 'Ma Ruthie', h: '{Name}Grandma', bio: '{City} season tickets since 1971. Bless every one of my boys.', seed: 14, fem: 1, older: 1 },
    party: { name: 'DJ Shuffle', h: '{Name}PartyBus', bio: 'Every win is a party. Every loss is a smaller party. {Name}.', seed: 15 },
    rivA: { name: 'Big Lou', h: 'Lou{Abbr}', bio: '{Name} til the end. If you root for the {Rival}, unfollow.', seed: 16 },
    rivB: { name: 'Carmen', h: 'Carmen{Abbr}', bio: '{Name} fan. Professional {Rival} hater (unpaid).', seed: 17, fem: 1 },
    stan: { name: '{Last} Szn', h: '{Last}Szn', bio: 'Fan account. {Player} is the best player in the world and it isn\'t close.', seed: 18 },
    mestan: { name: '{Last} Nation', h: '{Last}Nation', bio: 'Fan account for {Player}. Been here since day one. Turn notifications on.', seed: 19 },
    hater: { name: 'Unbothered Kev', h: 'KevWasRight', bio: 'Someone has to be honest about {Player}. Receipts pinned.', seed: 20 }
  };
  var BEAT_NAMES = ['Sam Ortega', 'Dana Whitlock', 'Ray Castellano', 'Priya Raman', 'Hank Ellery', 'Jo Bradley', 'Marisol Vega', 'Kenji Oduya',
    'Tess Halvorsen', 'Andre Lyle', 'Molly Fitch', 'Gus Kowalczyk', 'Bree Sandoval', 'Theo Marsh', 'Ines Calloway', 'Wade Pemberton',
    'Lena Szabo', 'Cal Okonkwo', 'Ruthanne Price', 'Dev Kapur', 'Nora Quist', 'Eddie Banfield', 'Simone Ardent', 'Luis Pardo',
    'Maggie Dunleavy', 'Omar Haddad', 'Fiona Kerr', 'Jules Abernathy', 'Pat Moreno', 'Corinne Laudet'];
  var OUTLETS = ['Ledger', 'Courier', 'Tribune', 'Herald', 'Gazette', 'Post', 'Dispatch', 'Sentinel'];

  // ------------------------------------------------------------------ memory (st.tw, saved with the career)
  // posts: newest first. A post: { id, a (account id), c (news|ana|meme|rum), t (text), at (minutes), l / rt / rp (likes,
  // reposts, replies), k (look: final, breaking, official, report, rumor, take, meme, fan), rep (replies shown in the thread),
  // ab (who it is about: 'p:id', 't:id', 'me'), g (trending topics), x (what liking it means to your coach / GM),
  // sc / tr / ct / ln / dr / aw (score, trade, contract, stat line, draft, award cards), img (a meme picture), q (quoted post) }.
  var MEM_V = 1, KEEP = 320, KEEP_HARD = 380;
  function mem(st) {
    var w = st.tw;
    if (!w || w.v !== MEM_V) w = st.tw = { v: MEM_V };
    w.n = w.n || 0;                  // last post id
    w.posts = w.posts || [];
    w.now = w.now || 0;              // the feed's clock (minutes)
    w.seen = w.seen || 0;            // the newest post id you have scrolled past
    w.done = w.done || {};           // batches already written (key -> 1), pruned every season
    w.used = w.used || {};           // line hash -> post counter when it was last used (no repeats)
    w.riv = w.riv || {};             // your head-to-heads: player id -> { n, mp, hp, w, l, po, on, nm, tid }
    w.rum = w.rum || [];             // open rumors (see 05-rumor)
    w.cred = w.cred || {};           // account id -> [right, wrong] on rumors
    w.tl = w.tl || {}; w.tlS = w.tlS || 0;   // this season's results per team ('WLLW...') for streaks
    w.snap = w.snap || {};           // what the career looked like at the last sync (to notice changes)
    w.arc = w.arc || {};             // running bits: Steele's rankings, Larry's record, the loyalist's mood, ...
    w.my = w.my || { lk: {}, rp: {}, ax: [], pr: {} };   // your likes, replies, recent actions that mattered, prompts used
    w.my.fl = w.my.fl || {};         // v32 the accounts you follow (account id -> 1): the Following tab
    if (!w.salt) w.salt = hash((st.player && st.player.name) + ':' + (st.rng || 0) + ':' + (st.player && st.player.number));
    return w;
  }
  function fansOf(st) {   // the recurring fans' teams, chosen once per career
    var w = mem(st);
    if (w.fans && w.fans.v === 1) return w.fans;
    var S = SimM(), R = mkRng(w.salt ^ 0x5a17), teams = st.league.teams.slice(), mine = (st.player.draft && st.player.draft.teamId) || st.player.teamId;
    var byR = teams.slice().sort(function (a, b) { return b.rating - a.rating; }), others = R.shuffle(teams.filter(function (t) { return t.id !== mine; }).map(function (t) { return t.id; }));
    var top = byR.filter(function (t) { return t.id !== mine; }).slice(0, 4).map(function (t) { return t.id; }), low = byR.filter(function (t) { return t.id !== mine; }).slice(-8).map(function (t) { return t.id; });
    var take = function (list) { for (var i = 0; i < list.length; i++) { var k = others.indexOf(list[i]); if (k >= 0) { others.splice(k, 1); return list[i]; } } return others.shift(); };
    var f = { v: 1, opt: mine, panic: mine, loyal: mine, gripe: take(R.shuffle(top)), ruth: take(R.shuffle(low)), party: take(others.slice(0, 6)), rivA: null, rivB: null, stan: null };
    var a = others.shift(), b = null, ra = S.team(st, a);
    others.slice().sort(function (x, y) { return Math.abs(S.team(st, x).rating - ra.rating) - Math.abs(S.team(st, y).rating - ra.rating); }).some(function (id) { b = id; return true; });
    f.rivA = a; f.rivB = b;
    var stars = []; st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (p.superstar && t.id !== mine) stars.push(p); }); });
    stars.sort(function (x, y) { return y.ovr - x.ovr; });
    f.stan = stars.length ? R.pick(stars.slice(0, 5)).id : null;
    w.fans = f;
    return f;
  }

  // ------------------------------------------------------------------ accounts
  var STYLES = ['grind', 'emoji', 'cryptic', 'funny', 'humble', 'loud', 'quiet'];
  function hasAcct(p) { return !!p && (p.superstar || p.star || u01(p.id + ':tw') < 0.42); }
  function pStyle(p) { return STYLES[hash(p.id + ':sty') % STYLES.length]; }
  function pHandle(p) {
    var f = clean(p.first || first(p.name)), l = clean(p.last || sur(p.name)), k = hash(p.id + ':h') % 6;
    if (p.nickname && k < 2 && clean(p.nickname).length >= 4) return clean(p.nickname);
    return [f + l, f + '_' + l, f.toLowerCase() + (p.number != null ? p.number : ''), 'Real' + f + l, l + (p.number != null ? p.number : ''), f + l + 'Jr'][k];
  }
  function teamFol(t) { return Math.round((900000 + (hash(t.id + ':fol') % 1000) * 3200) / 1000) * 1000; }
  function playerFol(p, st) {
    // v32: endorse.js keeps everybody's following now (it grows with their play, like yours); this was its starting point
    if (st) { try { var EN = EnM(); if (EN && EN.fansOf) return Math.round(EN.fansOf(st, p) / 100) * 100; } catch (e) { /* fall back */ } }
    var b = p.superstar ? 2800000 + (hash(p.id) % 900) * 9000 : p.star ? 420000 + (hash(p.id) % 900) * 1500 : 15000 + Math.pow(Math.max(0, (p.ovr || 60) - 55), 2) * 900;
    return Math.round(b / 100) * 100;
  }
  function acct(st, id, hint) {
    var S = SimM(), w = mem(st), a, c;
    if (CAST[id]) {
      a = Object.assign({ id: id }, CAST[id]);
      if (id === 'duke') { var eg = st.dyn && st.dyn.egg; if (eg && eg.done && eg.done.rings != null) a.bio = 'HALL OF FAMER. Period. DYNAMITE on HTV. Pitmaster (amateur). Lock it in the vault!'; }
      return a;
    }
    if (id === 'me') {
      var P = st.player, t = S.myTeam(st);
      return { id: 'me', name: P.name, handle: clean(P.name) || 'Rookie', tier: 'me', ver: (P.fame || 0) >= 25 ? 'blue' : null, fol: Math.round(P.fans || 2000),
        haters: Math.round(P.haters || 0), av: { k: 'me' }, color: t ? t.primary : '#ff5a4e', bio: P.position + ' for the ' + (t ? t.city + ' ' + t.name : 'league') + ' · #' + P.number + (P.nickname ? ' · "' + P.nickname + '"' : ''), tid: t ? t.id : null };
    }
    var k = String(id).split(':');
    if (k[0] === 'x') return crowdAcct(st, k[1]);
    if (k[0] === 'c') { var LV = typeof window !== 'undefined' && window.HR && window.HR.Love; return LV && LV.acct ? LV.acct(st, k[1]) : null; }   // v46 a Findr celebrity   // v34: a fan from the crowd in the replies
    if (k[0] === 't' || k[0] === 'b') {
      var T0 = S.team(st, k[1]); if (!T0) return null;
      if (k[0] === 't') return { id: id, name: T0.city + ' ' + T0.name, handle: clean(T0.name), tier: 'team', ver: 'gold', fol: teamFol(T0), av: { k: 'logo', tid: T0.id },
        color: T0.primary, tid: T0.id, bio: 'Official account of the ' + T0.city + ' ' + T0.name + '. ' + (T0.gm ? 'GM ' + T0.gm.name + ' · ' : '') + 'Head coach ' + (T0.coach ? T0.coach.name : '') + '.' };
      var i = st.league.teams.indexOf(T0), nmB = BEAT_NAMES[(i + (w.salt % 7)) % BEAT_NAMES.length], out = T0.city.split(' ')[0] + ' ' + OUTLETS[hash(T0.id + ':out') % OUTLETS.length];
      return { id: id, name: nmB, handle: clean(sur(nmB)) + 'On' + clean(T0.name), tier: 'insider', ver: 'blue', fol: 40000 + hash(T0.id + ':bf') % 120000, cred: 0.72,
        av: { k: 'face', seed: 7000 + i * 13, kit: T0.primary, fem: hash(nmB) % 2 }, color: T0.primary, tid: T0.id, title: T0.abbr + ' BEAT',
        bio: 'Covers the ' + T0.city + ' ' + T0.name + ' for the ' + out + '. DMs open for tips, closed for takes.' };
    }
    if (k[0] === 'p') {
      var p = findAnyP(st, k[1]), tt = p ? teamOf(st, p.id) : null;
      if (!p) { var rp = findRetP(st, k[1]); if (rp) return retAcct(st, id, rp); }
      if (!p) return hint ? { id: id, name: hint.n || 'Former player', handle: hint.h || 'former', tier: 'player', ver: null, fol: 1000, av: { k: 'mono', t: (hint.n || '?').charAt(0), c1: '#3d3870', c2: '#f4f1ff' }, color: '#9d97c9', gone: 1 } : null;
      var sty = pStyle(p), emo = { emoji: ' 🏀', grind: ' 🦾', loud: ' 🔥', funny: ' 🤡', cryptic: '', humble: ' 🙏', quiet: '' }[sty];
      var BIO = { grind: 'Locked in. {T}. #{num}', emoji: '🏀🏀🏀 {T} #{num} 🙏', cryptic: '·', funny: 'professional basketball player and amateur comedian. {T} #{num}', humble: 'Blessed to hoop for {T}. God first.', loud: 'BEST IN THE WORLD (in my opinion). {T} #{num}', quiet: '{T}' };
      return { id: id, name: p.name + (hash(p.id + ':e') % 3 === 0 ? emo : ''), handle: pHandle(p), tier: 'player', ver: (p.superstar || p.star || p.ovr >= 76) ? 'blue' : null, fol: playerFol(p, st),
        av: { k: 'player', pid: p.id }, color: tt ? tt.primary : '#9d97c9', tid: tt ? tt.id : null, sty: sty, pid: p.id,
        bio: bioOf(st, p, tt, sty, BIO) };
    }
    if (id === 'loyal') {
      var L = S.team(st, fansOf(st).loyal); if (!L) return null;
      return { id: id, name: 'Mike Tulowski', handle: clean(L.name) + 'TilIDie', tier: 'analyst', ver: null, fol: 41000, av: { k: 'face', seed: 9090, kit: L.primary },
        color: L.primary, tid: L.id, title: L.abbr + ' LOYALIST', bio: 'Host of ' + L.name + ' Til I Die (the podcast). Every ' + L.name + ' loss is a conspiracy and I can prove it.' };
    }
    if (k[0] === 'f') {
      var fa = FANS[k[1]], F = fansOf(st); if (!fa) return null;
      var tid = F[k[1]], T1 = k[1] === 'stan' || k[1] === 'mestan' || k[1] === 'hater' ? null : S.team(st, tid), pl = null;
      if (k[1] === 'stan') { pl = findAnyP(st, F.stan); T1 = pl ? teamOf(st, pl.id) : null; }
      if (k[1] === 'mestan' || k[1] === 'hater') { pl = { name: st.player.name, last: sur(st.player.name) }; T1 = S.myTeam(st); }
      var rv = k[1] === 'rivA' ? S.team(st, F.rivB) : k[1] === 'rivB' ? S.team(st, F.rivA) : null;
      var mp = { Name: T1 ? clean(T1.name) : 'Hoops', Abbr: T1 ? T1.abbr : 'HL', City: T1 ? T1.city : 'this city', Rival: rv ? rv.name : 'rest of the league',
        Last: pl ? clean(pl.last || sur(pl.name)) : 'Hoops', Player: pl ? pl.name : 'him' };
      mp.Name = mp.Name.replace(/s$/, k[1] === 'opt' || k[1] === 'ruth' ? '' : 's').replace(/ss$/, 's');
      return { id: id, name: fill(fa.name, mp), handle: fill(fa.h, mp), tier: 'fan', ver: null, fol: 300 + hash(id + w.salt) % 9000, av: { k: 'face', seed: fa.seed * 97 + (w.salt % 50), kit: T1 ? T1.primary : '#3d3870', fem: fa.fem, older: fa.older },
        color: T1 ? T1.primary : '#9d97c9', tid: T1 ? T1.id : null, fan: k[1], bio: fill(fa.bio, mp) };
    }
    return null;
  }
  // v37 (Shine): a retired player keeps his account: same handle, same face, same followers. The bio says where he went.
  function retAcct(st, id, r) {
    var S = SimM(), lt = r.tid ? S.team(st, r.tid) : null, sty = pStyle(r), fol;
    try { fol = playerFol(r, st); } catch (e) { fol = playerFol(r); }
    var T = lt ? lt.city + ' ' + lt.name : 'the league', bits = [];
    if (r.why === 'overseas') bits.push('Hooping overseas now. Formerly ' + T + ' #' + r.number + '.');
    else bits.push({ grind: 'Retired. ' + (r.yrs || 1) + ' seasons. Still in the gym at 6am 🦾', emoji: 'Retired 🏀🙏 Forever ' + T + ' #' + r.number,
      cryptic: 'retired.', funny: 'Retired professional basketball player. Current professional napper. Formerly ' + T + '.',
      humble: 'Retired. Blessed to have played ' + (r.yrs || 1) + ' seasons. God first.', loud: 'RETIRED. STILL THE BEST IN THE WORLD (in my opinion).',
      quiet: 'Retired. ' + T + '.' }[sty] || 'Retired.');
    if (r.hof) bits.push('🏛️ Hall of Fame, Class of ' + (yearOf(r.hof) + 1) + '.');
    else if (r.mvp) bits.push(r.mvp + '× MVP.');
    if (r.rings) bits.push(new Array(Math.min(r.rings, 5) + 1).join('💍'));
    return { id: id, name: r.name, handle: pHandle(r), tier: 'player', ver: (r.superstar || r.star || r.hof || (r.ovr || 0) >= 76) ? 'blue' : null, fol: fol,
      av: { k: 'player', pid: r.id, kt: r.tid }, color: lt ? lt.primary : '#9d97c9', tid: null, sty: sty, pid: r.id, ret: 1, hof: r.hof || 0,
      title: r.hof ? 'HALL OF FAMER' : r.why === 'overseas' ? 'PLAYS OVERSEAS' : 'RETIRED', bio: bits.join(' ') };
  }
  function teamOf(st, pid) {
    if (pid === 'me') return SimM().myTeam(st);
    var T = st.league.teams;
    for (var i = 0; i < T.length; i++) for (var j = 0; j < T[i].roster.length; j++) if (T[i].roster[j].id === pid) return T[i];
    return null;
  }

  // ------------------------------------------------------------------ a batch of posts
  // Every batch is keyed (a game night, a pregame, a day of free agency...), written once, and given a window of time.
  // Lines come from pools; a line used recently is skipped so the same joke doesn't come back next week.
  function Batch(st, key, t0, t1) {
    var w = mem(st), C = { st: st, w: w, S: SimM(), F: FOM(), D: DynM(), key: key, t0: t0, t1: Math.max(t0 + 30, t1 || t0 + 300), out: [], R: mkRng(hash(w.salt + ':' + key)) };
    C.time = function (o) { return o && o.at != null ? o.at : o && o.dt != null ? C.t0 + o.dt : C.t0 + C.R.int(0, C.t1 - C.t0); };
    return C;
  }
  function seenText(w, text) {
    var h = hash(text), lim = w.posts.length;
    for (var i = 0; i < lim; i++) if (w.posts[i].h === h) return true;
    return false;
  }
  // pick a line for an account from a pool, avoiding the ones it used lately
  function line(C, a, pool, map) {
    if (!pool || !pool.length) return '';
    var w = C.w, now = w.n + C.out.length, best = null, bestAge = -1, start = C.R.int(0, pool.length - 1);
    for (var i = 0; i < pool.length; i++) {
      var tpl = pool[(start + i) % pool.length], k = hash(a + '|' + tpl), last = w.used[k];
      if (last == null) { best = tpl; break; }
      if (now - last > bestAge) { bestAge = now - last; best = tpl; }
    }
    w.used[hash(a + '|' + best)] = now;
    return fill(typeof best === 'function' ? best(C) : best, map || {});
  }
  function engage(C, ac, mag) {
    var f = (ac && ac.fol) || 1000, tier = ac ? ac.tier : 'fan', base = { official: 0.0011, media: 0.0009, insider: 0.0016, analyst: 0.0022, team: 0.0016, player: 0.0035, meme: 0.004, rumor: 0.0018, fan: 0.006, me: 0.012, celeb: 0.004 }[tier] || 0.002;
    var l = Math.round(f * base * (mag || 1) * (0.45 + C.R.f() * 1.3) + C.R.int(0, 6));
    if (tier === 'fan' && mag >= 2) l += C.R.int(40, 900) * mag;   // a fan post that goes viral
    var rt = Math.round(l * (0.08 + C.R.f() * 0.22)), rp = Math.round(l * (0.025 + C.R.f() * 0.07)) + C.R.int(0, 3);
    return { l: l, rt: rt, rp: rp };
  }
  // add a post. o: { at | dt, k, mag, ab, g, x, sc, tr, ct, ln, dr, aw, img, q, bk, rum }
  function post(C, a, cat, text, o) {
    o = o || {};
    if (!text) return null;
    text = String(text).replace(/\s+([,.!?])/g, '$1').replace(/ {2,}/g, ' ').trim();
    if (seenText(C.w, text) || C.out.some(function (x) { return x.t === text; })) return null;
    var p = { a: a, c: cat, t: text, at: C.time(o), k: o.k || null };
    ['ab', 'g', 'x', 'sc', 'tr', 'ct', 'ln', 'dr', 'aw', 'img', 'q', 'bk', 'rum', 'hint', 'tm'].forEach(function (f) { if (o[f] != null) p[f] = o[f]; });
    p._mag = o.mag || 1;
    if (o.rx != null) p._rx = o.rx;   // v84: what the post is about, for the crowd's replies (02d-rx.js)
    if (o.rxd != null) p._rxd = o.rxd;   // ...and what it is about unless the post itself says more (a meme, a card)
    C.out.push(p);
    return p;
  }
  function reply(C, p, a, text, o) {
    if (!p || !text) return null;
    o = o || {};
    p.rep = p.rep || [];
    if (p.rep.filter(function (r) { return String(r.a).indexOf('x:') !== 0; }).length >= (p.a === 'me' ? 40 : 6)) return null;   // the crowd doesn't count
    var prev = p.rep.length ? p.rep[p.rep.length - 1].at : p.at;
    var r = { a: a, t: String(text).trim(), at: Math.min(prev + (o.dt != null ? o.dt : C.R.int(2, 40)), (p.at || 0) + 600) };
    if (o.to) r.to = o.to;
    p.rep.push(r);
    return r;
  }
  function commit(C) {
    var w = C.w, st = C.st;
    if (!C.out.length) return [];
    C.out.sort(function (x, y) { return x.at - y.at; });
    C.out.forEach(function (p) {
      var ac = acct(st, p.a);
      p.id = ++w.n;
      crowdOthers(C, p, ac);
      var e = engage(C, ac, p._mag); p.l = e.l; p.rt = e.rt; p.rp = e.rp + (p.rep ? p.rep.length : 0);
      if (p.a.indexOf('p:') === 0 && ac) p.hint = { n: ac.name, h: ac.handle };
      (p.rep || []).forEach(function (r) { var ra = acct(st, r.a); r.l = Math.max(0, Math.round(engage(C, ra, 0.5).l * 0.35)); if (r.a.indexOf('p:') === 0 && ra) r.hint = { n: ra.name, h: ra.handle }; });
      delete p._mag; delete p._rx; delete p._rxd;
      if (p.rum && typeof p.rum === 'object') { p.rum.p = p.id; p.rum.st = 'o'; p.rum.at = p.at; w.rum.push(p.rum); p.rs = 'o'; delete p.rum; }
      p.h = hash(p.t);
      w.now = Math.max(w.now, p.at + 12);
    });
    w.posts = C.out.slice().reverse().concat(w.posts);
    w.posts.sort(function (a, b) { return (b.at - a.at) || (b.id - a.id); });
    prune(w);
    return C.out;
  }
  var CROWD_FRESH = 70;   // v34.2: the newest posts keep every crowd reply
  function prune(w) {
    // v32: the other teams' routine posts (tm: 03e-teams.js) are kept apart: the last TEAM_KEEP per team
    var tc = {}, nm = 0;
    if (w.posts.some(function (p) { return p.tm; })) w.posts = w.posts.filter(function (p) { if (!p.tm) { nm++; return true; } tc[p.a] = (tc[p.a] || 0) + 1; return tc[p.a] <= TEAM_KEEP; });
    else nm = w.posts.length;
    if (nm > KEEP_HARD) {
      // past KEEP, only posts about you that mattered (awards, trades, signings, records) are kept a while longer
      var keep = [], extra = 0;
      var i = 0;
      w.posts.forEach(function (p) {
        if (p.tm) { keep.push(p); return; }
        if (i++ < KEEP) keep.push(p);
        else if (extra < KEEP_HARD - KEEP && p.ab && p.ab.indexOf('me') >= 0 && (p.bk || p.aw || p.ct || p.tr)) { keep.push(p); extra++; }
      });
      w.posts = keep;
    }
    // v34.2: older posts keep a sample of their crowd replies (the reply count on the post stays as it was)
    var j = 0;
    w.posts.forEach(function (p) {
      if (p.tm || !p.rep || j++ < CROWD_FRESH) return;
      var cap = p.a === 'me' ? 12 : 5, c = 0;
      if (p.rep.length > cap) p.rep = p.rep.filter(function (r) { return String(r.a).indexOf('x:') !== 0 || c++ < cap; });
    });
    var lim = w.n + 200 - 600, k;
    for (k in w.used) if (w.used[k] < lim) delete w.used[k];
  }
  function quote(p) { return p && p.id ? p.id : null; }

  // ------------------------------------------------------------------ facts the posts are written from
  function teamT(C, id) { return C.S.team(C.st, id); }
  function rankMap(C) {
    if (C._rk) return C._rk;
    var m = {}; (C.S.standings(C.st) || []).forEach(function (r, i) { m[r.team.id] = { rank: i + 1, w: r.w, l: r.l, pct: r.pct }; });
    return (C._rk = m);
  }
  function recStr(C, id) { var r = rankMap(C)[id]; return r ? r.w + '-' + r.l : '0-0'; }
  function streakOf(C, id) {
    var s = C.w.tl[id] || ''; if (!s) return 0;
    var c = s.charAt(s.length - 1), n = 0;
    for (var i = s.length - 1; i >= 0 && s.charAt(i) === c; i--) n++;
    return c === 'W' ? n : -n;
  }
  function avg(C, p) { try { return C.S.seasonAvg(C.st, p); } catch (e) { return null; } }
  function nick(p) { return p && p.nickname ? p.nickname : null; }
  function callName(C, p) {   // how people online refer to a player: the nickname for stars, else the surname
    if (!p) return 'him';
    if (p.isMe || p === C.st.player) return C.st.player.nickname && C.R.chance(0.35) ? C.st.player.nickname : sur(C.st.player.name);
    return p.nickname && (p.superstar || p.star) && C.R.chance(0.5) ? p.nickname : (p.last || sur(p.name));
  }
  function meP(C) { return C.st.player; }
  function myT(C) { return C.S.myTeam(C.st); }
  // a box line from a league player's recent-games log, if he played in this game (gl: [s, po, opp, home, win, us, them, ...16])
  function glLine(C, p, oppId, us, them) {
    var g = p && p.gl && p.gl[0];
    if (!g || g[0] !== C.st.season || g[2] !== oppId || g[5] !== us || g[6] !== them || !g[7]) return null;
    return { min: g[9], pts: g[10], oreb: g[11], reb: g[12], ast: g[13], stl: g[14], blk: g[15], tov: g[16], fgm: g[17], fga: g[18], tpm: g[19], tpa: g[20], ftm: g[21], fta: g[22] };
  }
  function ts(L) { var d = 2 * ((L.fga || 0) + 0.44 * (L.fta || 0)); return d ? Math.round(L.pts / d * 1000) / 10 : 0; }
  function lineTxt(L) { return L.pts + ' PTS · ' + L.reb + ' REB · ' + L.ast + ' AST'; }
  function fgTxt(L) { return L.fgm + '-of-' + L.fga; }
  function ln(pid, name, tid, L, extra) {
    var o = { pid: pid, n: name, tid: tid, pts: L.pts, reb: L.reb, ast: L.ast, fgm: L.fgm, fga: L.fga, tpm: L.tpm || 0, tpa: L.tpa || 0, stl: L.stl || 0, blk: L.blk || 0 };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }
  function lookOf(C, pid) {
    if (pid === 'me') { var P = C.st.player, t = myT(C); return { look: copy(P.look), num: P.number, tid: t ? t.id : null }; }
    var p = findAnyP(C.st, pid), t2 = p ? teamOf(C.st, pid) : null;
    return p ? { look: copy(p.look), num: p.number, tid: t2 ? t2.id : null } : null;
  }
  function hostOp(C, who) { var m = C.st.dyn && C.st.dyn.me; return m && m[who] != null ? m[who] : 0; }
  function bias(C) { return (C.st.dyn && C.st.dyn.bias) || {}; }
  function findP(C, id) { return id === 'me' ? null : findAnyP(C.st, id); }

  // ------------------------------------------------------------------ player bios (v29c)
  // The league's hand-made stars have bios written for them. Everyone else in the top 100 (ranked by overall once a
  // season) gets a bio built from his real career: All-Star nods, rings, nickname, archetype, origin story, old teams,
  // years in the league, his three intangibles, plus one off-court detail. The top 25 get the fullest version. No two
  // top-100 bios are the same. The rest of the league keeps the short bios their posting style gives them.
  var HAND_BIO = {
    'Jericho Vance': 'Case closed. ⚖️ {T} #{num}. Both ends, every night. Law school applications on hold (permanently).',
    'Kingston Blaze': '👑 Kingpin. Bucket getter by trade. {T} #{num}. Free throws are free for a reason.',
    'Atlas Brandvold': '7\'3". Gentle giant off the floor, not on it. Woodworker 🪵 Dog dad 🐕 {T} #{num}',
    'Dashiell Quintero': 'Dash 💨 PG for the {T}. Fastest first step in the league (ask around). Coffee before film ☕',
    'Orion Castellanos': '✨ STARBOY ✨ {T} #{num} · aspiring astronaut · bad at chess, working on it',
    'Ezekiel Holloway': '.',
    'Cassius Delacroix': 'Silk. Pass first, ask questions never. Jazz records & fountain pens. {T}.',
    'Thaddeus Nwankwo': 'THUNDERCLAP ⚡ Lob it anywhere. Block party every night. {T} #{num}. Mama\'s first born.',
    'Jaxon Ridley': '5\'11" on a good day 🚀 Jetpack. {T} #{num}. Short king energy only.',
    'Dmitri Volkonsky': 'Seven-footer who shoots threes. Calm as ice 🧊 {T} #{num}. Chess rating: classified.',
    'Malachi Sterling': 'Midnight 🌙 Iso is an art form. {T} #{num}. I\'ll be in the gym after you leave.',
    'Amari Whitfield': '👻 you won\'t see me coming. {T} #{num}. Your ankles, my business.',
    'Rocco Valentino': 'Wrecking Ball. Rebounds are a love language. Nonna\'s meatballs > yours. {T} #{num}',
    'Kenji Moriyama': 'Katana 🗡️ Lock you up, then hit the corner three. {T} #{num}. Ramen ranker (unofficial).',
    'Phoenix Abernathy': 'Rise 🔥 Dunk first, apologize later. {T} #{num}. Sneaker closet needs its own zip code.'
  };
  var ORIGIN_BIO = {
    college4: ['Four years of college and a degree to prove it 🎓', 'Graduated. With a diploma. Mom framed it.'],
    oneanddone: ['One year of college. Zero regrets.', 'One and done. Still owe my coach a phone call.'],
    smalltown: ['Small town, big dreams 🌾', 'From a town with one stoplight. Still go back every summer.'],
    latebloomer: ['Cut from my high school team. Twice.', 'Late bloomer. Right on time.'],
    liga: ['Came up overseas in the Liga 🌍', 'Liga-made. Paid my dues in three languages.'],
    streetballer: ['Blacktop raised 🌆', 'Streetball first. Rules second.'],
    gymrat: ['Gym rat since second grade.', 'Gym rat. The janitor has my number.'],
    hoopfamily: ['Basketball family. Dad still thinks he could guard me.', 'Hoop family. Thanksgiving is a 3-on-3.'],
    juco: ['JUCO product. Ask me about bus rides.', 'JUCO to the league. Don\'t tell me what\'s possible.'],
    football: ['Former QB. Still the best arm on the team 🏈', 'Football convert. I still celebrate like it\'s a touchdown.'],
    prep: ['Prep school kid. Blazer still fits.', 'Prep school product. Yes, I can tie a tie.'],
    armybrat: ['Army brat. Nine schools, six states.', 'Army kid. I make my bed every morning.'],
    tournament: ['March made me.', 'Tournament legend. You remember the shot.'],
    undrafted: ['UNDRAFTED. Remember that.', 'Sixty names got called before mine. None.'],
    coachskid: ['Coach\'s kid. Grew up on the bench.', 'Coach\'s kid. I see the play before you call it.'],
    mixtape: ['Yes, that mixtape was me 📼', 'The mixtape kid. Grew up, kept the handle.'],
    comeback: ['Came back from everything.', 'Comeback story. Still being written.'],
    prodigy: ['Been famous since 14.', 'They put me on a magazine at 15. I read it every year.'],
    burnout: ['Found the love again.', 'Walked away once. Glad I came back.'],
    glass: ['Healthy and grateful 🙏', 'Trainer\'s favorite patient. Healthy now.'],
    themiss: ['I remember the miss. So should you.', 'Missed the big one once. Never again.'],
    homeless: ['Slept in cars. Now I sign autographs. God is real.', 'From the back seat to the big stage.'],
    dirtcourt: ['Learned on a dirt court.', 'Dirt court, crooked rim. Look at me now.'],
    legacy: ['Second generation. Building my own name.', 'My dad\'s jersey is in the rafters. Mine will be too.'],
    gymborn: ['Born in a gym (literally, ask my mom)', 'Born in the gym. Raised in it too.'],
    chosen: ['Chosen.', 'They picked me. I picked the work.']
  };
  var HOBBY_BIO = ['Girl dad 👧', 'Boy dad x2', 'Dog dad 🐕', 'Cat dad (don\'t tell the team) 🐈', 'Husband. Father.', 'Sneakerhead 👟',
    'Amateur chef 🍳', 'Coffee snob ☕', 'Producer on the side 🎹', 'Fisherman 🎣', 'Anime watcher 📺', 'Reads a book a week 📚',
    'Plant dad 🪴', 'Bowling league champ 🎳', 'Golfer (badly) ⛳', 'Gamer 🎮', 'Film nerd 🎬', 'Learning guitar 🎸', 'Chess ♟️',
    'Fashion week regular', 'Pilot\'s license in progress ✈️', 'Vinyl collector', 'Sudoku guy', 'Car guy 🏎️', 'Poetry on Sundays',
    'Painter (abstract, don\'t ask) 🎨', 'Card collector', 'Spades champion ♠️', 'Grill master 🔥', 'Ice cream critic 🍦', 'Watch guy ⌚',
    'Learning Spanish', 'Photographer 📷', 'Hiker 🥾', 'Bird watcher 🐦', 'Mama\'s boy', 'Uncle of the year', 'Pickleball menace',
    'Barber in another life 💈', 'Kid at heart 🧸', 'Puzzle guy 🧩', 'Coffee shop owner ☕', 'Sneaker designer in training'];
  var CRYPTIC_BIO = ['…', '🤫', '🕊️', '—', 'they know.', 'patience.', 'it is what it is.', 'one day.', 'quiet.', '🌑', 'soon.', '∞',
    'still here.', 'watch.', '🧩', '🔒', 'mind yours.', 'ok.', '⏳', 'free.', 'later.', 'no comment.', '1 of 1', '🧘🏾', 'rent free.',
    'unbothered.', '✝️', 'in due time.', 'eyes up.', '🎯', 'shhh.', 'locked.', 'still.', 'ask about me.', 'nah.', '🌊', 'hm.', 'focused.',
    'you\'ll see.', 'no days.', 'remember.', 'trust me.', 'peace.', '🧠', 'only up.'];
  var JOKE_BIO = ['professional basketball player and amateur comedian', 'will trade jersey for snacks', 'my mom runs my fan page (hi mom)',
    'bad at free throws, great at Mario Kart', 'not the {Tn} mascot, stop asking', 'allergic to defense (working on it)',
    'still waiting on my Dancing With The Stars call', 'undefeated at Uno in this locker room', 'I don\'t read the comments (I read every comment)',
    'my handle is better than my handle', 'six feet of charisma, the rest is leg', 'reply guy in my free time', 'certified bench celebrator',
    'tallest person at every party', 'lost a dunk contest to my nephew'];
  var LOUD_BIO = ['BEST {POS} IN THE LEAGUE (IN MY OPINION)', 'HIM.', 'NEXT MVP. SAVE THIS.', 'TOP 5. ARGUE WITH THE WALL.', 'THEY CAN\'T GUARD ME',
    'BUCKETS. THAT\'S THE BIO.', 'UNDERRATED AND TIRED OF IT', 'THE PROBLEM.', 'DON\'T @ ME UNLESS YOU\'RE COMING TO THE GAME', 'MY CITY. MY HOUSE.'];
  var GRIND_BIO = ['4:30am club', 'Locked in.', 'No days off.', 'First in, last out.', 'Outwork everybody.', 'Film. Lift. Shoot. Repeat.',
    'Earned, not given.', 'Discipline > motivation', 'Get better every day.', 'Hungry.'];
  var HUMBLE_BIO = ['God first. Family second. Hoops third.', 'Blessed beyond measure 🙏', 'Grateful for every day.', 'Phil 4:13',
    'Living the dream. Never taking it for granted.', 'Thank you for the love 🙏', 'God did.', 'Humble and hungry.'];
  var ARCH_BIO = ['Certified {A}', '{A} by trade', 'Resident {A}', 'Professional {A}', 'Your favorite {A}'];
  var POS_FULL = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'center' };

  // one bio per player for the whole season, kept in st.tw.bio so it survives a reload
  function bioBook(st) {
    var w = mem(st);
    if (w.bio && w.bio.s === st.season) return w.bio;
    var all = [];
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { all.push(p); }); });
    all.sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); });   // same order as the Top 25 page
    var book = { s: st.season, m: {} }, used = {};
    w.bio = book;
    Object.keys(HAND_BIO).forEach(function (k) { used[HAND_BIO[k]] = 1; });
    all.slice(0, 100).forEach(function (p, i) {
      if (HAND_BIO[p.name]) { book.m[p.id] = [i + 1, -1]; return; }
      var tt = teamOf(st, p.id), v, txt;
      for (v = 0; v < 60; v++) { txt = buildBio(st, p, tt, i + 1, v); if (!used[txt]) break; }
      used[txt] = 1; book.m[p.id] = [i + 1, v];
    });
    book.cut = all.length >= 100 ? all[99].ovr || 0 : 0; book.c25 = all.length >= 25 ? all[24].ovr || 0 : 0;
    return book;
  }
  function bioOf(st, p, tt, sty, BIO) {
    var T = tt ? tt.city + ' ' + tt.name : 'Free agent';
    if (HAND_BIO[p.name]) return fill(HAND_BIO[p.name], { T: T, num: p.number }) + (p.rings ? ' ' + new Array(Math.min(p.rings, 5) + 1).join('💍') : '');
    var bk = bioBook(st), e = bk.m[p.id];
    if (!e && (p.ovr || 0) >= (bk.cut || 999)) e = bioJoin(st, bk, p, tt, 100);   // climbed into the top 100 mid-season
    else if (e && e[0] > 25 && e[1] >= 0 && (p.ovr || 0) > (bk.c25 || 999)) e = bioJoin(st, bk, p, tt, 25);   // ...or into the top 25
    if (e) return buildBio(st, p, tt, e[0], e[1]);
    return fill(BIO[sty], { T: T, num: p.number });
  }
  function bioJoin(st, bk, p, tt, rank) {
    var used = {}, v, txt;
    Object.keys(HAND_BIO).forEach(function (k) { used[HAND_BIO[k]] = 1; });
    Object.keys(bk.m).forEach(function (id) { var q = id !== p.id && findAnyP(st, id), e = bk.m[id]; if (q && e[1] >= 0) used[buildBio(st, q, teamOf(st, id), e[0], e[1])] = 1; });
    for (v = 0; v < 60; v++) { txt = buildBio(st, p, tt, rank, v); if (!used[txt]) break; }
    return (bk.m[p.id] = [rank, v]);
  }
  // Personality leads: his posting voice, his intangibles and his life off the floor. Real facts (rings, All-Star
  // nods, nickname, archetype, where he came from) are a seasoning, one or two at most.
  var VOICE_BIO = {
    grind: GRIND_BIO.concat(['500 makes before breakfast', 'Sleep is a reward.', 'Comfort is the enemy.', 'The work doesn\'t lie.',
      'Quiet grind. Loud results.', 'Never satisfied.', 'Last one out of the gym', 'Process over everything', 'Built, not born.', 'The gym is my office']),
    humble: HUMBLE_BIO.concat(['Just a kid living a dream', 'Always for the team.', 'Thankful for every rep', 'Faith. Family. Hoops.',
      'Everything for my mom', 'Small part of something bigger', 'Win together.', 'Never forget where you came from', 'Grateful, not satisfied']),
    loud: LOUD_BIO.concat(['GREATEST SHOW ON HARDWOOD', 'I SAID WHAT I SAID', 'COOK SZN 🧑‍🍳', 'YOUR FAVORITE PLAYER\'S NIGHTMARE', 'TALK TO ME NICE',
      'MVP LOADING...', 'THEY KNOW WHO I AM', 'SPEAK IT INTO EXISTENCE', 'LOUD ON PURPOSE', 'COME SEE ME']),
    funny: JOKE_BIO.concat(['part-time hooper, full-time menace', 'emotionally attached to my headband', 'only here for the post-game food',
      'my coach blocked me (jk) (unless?)', 'zero dunk contest invites, ask why', 'lowkey the best dancer in the league', 'will rate your dog 🐶',
      'certified group chat ruiner']),
    emoji: ['🏀💯🙏', '😤🏀🔥', 'hoop 🏀 eat 🍔 sleep 😴 repeat 🔁', '❤️🏀 always', '🌍✈️🏀', 'blessed 🙏✨', 'vibes only ✌️😎', '👑🏀💍 (soon)',
      '🎮🍕🏀', '😈🔥', '🌴☀️🏀', '🎧🏀💭', '🙏🏾💪🏾🏀', '🫡🏀', '🍀🏀🍀', '⛹🏾‍♂️💨'],
    quiet: ['Hooper.', 'Basketball player.', 'Low-key.', 'Not much for words.', 'Here to play.', 'Private person.', 'Work speaks.', 'Family.',
      'Simple.', 'Keep it moving.', 'Just hoop.', 'Minding my business.']
  };
  var TRAIT_BIO = {
    calm: ['Calm is a superpower.', 'Heart rate never goes up.', 'Nothing rattles me.', 'Ice in the veins 🧊'],
    hot: ['Emotional. Sue me.', 'I play angry. It works.', 'Heart on my sleeve.', 'Passion over poise.'],
    hustle: ['First in, last out.', 'Dives on the floor in pickup games.', 'Charges are free.', 'Every loose ball is mine.'],
    lazy: ['Work smarter.', 'Efficiency is a love language.'],
    kind: ['Founder, the {Last} Family Foundation 💛', 'Reading program for {City} kids 📚', 'Free camps every summer. DM for info.', 'Big brother to everybody.'],
    cold: ['Not here to make friends.', 'Friends off the court. Maybe.', 'Respect > likes.']
  };
  function buildBio(st, p, tt, rank, v) {
    var S = SimM(), R = mkRng(hash(p.id + ':bio:' + v)), sty = pStyle(p), top = rank <= 25;
    var T = tt ? tt.city + ' ' + tt.name : 'Free agent', Tn = tt ? tt.name : 'free agency', num = p.number, nick = p.nickname;
    var tr = p.traits || {}, exp = p.exp || 0, as = p.as || 0, rings = p.rings || 0, A = p.archetype && p.archetype.base;
    if (sty === 'cryptic') {
      var cp = CRYPTIC_BIO.slice();
      if (nick) cp.push(String(nick).toLowerCase() + '.');
      cp.push('#' + num, num + '.', '🤐 ' + num);
      var c = cp[(hash(p.id + ':cr') + v * 7) % cp.length];
      return top && as ? c + ' ' + new Array(Math.min(as, 6) + 1).join('⭐') : c;
    }
    var mp = { Tn: Tn, City: tt ? tt.city : 'my city', Last: p.last || sur(p.name), POS: (POS_FULL[p.pos] || 'player').toUpperCase() };
    // personality
    var vp = R.shuffle(VOICE_BIO[sty] || VOICE_BIO.quiet), voice = [fill(vp[0], mp), fill(vp[1], mp)];
    var tp = [];
    if ((tr.composure || 50) >= 62) tp.push('calm'); else if ((tr.composure || 50) <= 38) tp.push('hot');
    if ((tr.hustle || 50) >= 62) tp.push('hustle'); else if ((tr.hustle || 50) <= 35) tp.push('lazy');
    if ((tr.compassion || 50) >= 62) tp.push('kind'); else if ((tr.compassion || 50) <= 35) tp.push('cold');
    var trait = tp.length ? fill(R.pick(TRAIT_BIO[R.pick(tp)]), mp) : null;
    var hob = HOBBY_BIO[(hash(p.id + ':hob') + v * 5) % HOBBY_BIO.length];
    // a fact or two
    var facts = [];
    if (rings) facts.push(sty === 'loud' ? rings + 'X CHAMP 💍' : rings + 'x Champion 💍');
    if (as) facts.push(sty === 'loud' ? as + 'X ALL-STAR' : as + 'x All-Star');
    if (nick) facts.push(R.pick(['"' + nick + '"', 'aka ' + nick, 'They call me ' + nick]));
    var back = ORIGIN_BIO[p.origin] ? R.pick(ORIGIN_BIO[p.origin]) : null;
    var cx = p.cx || [], firstT = cx.length ? cx[0].t : null, oldT = firstT && tt && firstT !== tt.id ? S.team(st, firstT) : null;
    if (!back && oldT) back = R.pick(['Forever grateful to ' + oldT.city, 'Started in ' + oldT.city + '. Never forget it.']);
    if (!back && exp >= 10) back = R.pick(['Year ' + (exp + 1) + '. Still here.', exp + ' seasons deep.']);
    if (!back && exp <= 1) back = 'Year ' + (exp + 1) + '. Just getting started.';
    if (!facts.length && A) facts.push(fill(R.pick(ARCH_BIO), { A: A }));
    var fact = facts.length ? facts[top ? 0 : R.int(0, facts.length - 1)] : null;
    var teamLine = sty === 'quiet' ? R.pick([T, (POS_FULL[p.pos] ? cap1(POS_FULL[p.pos]) : p.pos) + ', ' + T, T + ' #' + num])
      : R.pick([T + ' #' + num, '#' + num + ' for the ' + T, 'Hooping for the ' + T]);
    // what goes in, most important first; then trimmed to fit
    var want = top ? [voice[0], trait, fact, hob, back, voice[1]] : [voice[0], R.chance(0.5) ? trait : hob, R.chance(0.45) ? fact : back];
    want = want.filter(Boolean).slice(0, top ? 5 : 3);
    if (sty === 'quiet') want = want.slice(0, 2);
    var sep = [' · ', ' | ', '. ', ' / '][hash(p.id + ':sep') % 4];
    var join = function (a) { return a.map(function (x) { return sep === '. ' ? String(x).replace(/[.!]$/, '') : x; }).join(sep); };
    var order = function (a) { var b = a.slice(), at = Math.min(b.length, hash(p.id + ':tl') % 2 ? b.length : 1); b.splice(at, 0, teamLine); return b; };
    var out = join(order(want));
    while (out.length > 150 && want.length > 1) { want.pop(); out = join(order(want)); }
    if (sty === 'emoji' && !/[\u{1F300}-\u{1FAFF}]$/u.test(out)) out += ' ' + R.pick(['🏀🔥', '🙏🏀', '💯', '✨']);
    if (sty === 'grind') out += ' 🦾';
    return out;
  }

  // ------------------------------------------------------------------ v34 (Shine): the crowd in the replies
  // Real threads are loud. Your posts fill up with replies from random fans ("x:<n>" accounts, made from a number):
  // at least 8 on day one, more as your fame grows, at least 25 for The Chosen One. Posts about you and the bigger
  // posts in the league get a few crowd replies too. The tone follows the post (a win, a loss, a joke, a hot take,
  // a cryptic "."), and the share of haters in your replies grows with your haters count.
  var CROWD_F = ['Jay', 'Marcus', 'Tasha', 'Dre', 'Kev', 'Bri', 'Tony', 'Nia', 'Chris', 'Mike', 'Ash', 'Jordan', 'Dee', 'Ray', 'Kayla', 'Luis', 'Sam',
    'Trey', 'Mo', 'Jess', 'Andre', 'Lex', 'Tyler', 'Imani', 'Big', 'Lil', 'Coach', 'Uncle', 'Auntie', 'Danny', 'Rico', 'Zay', 'Keisha', 'Nate', 'Paul',
    'Gabe', 'Monique', 'Tre', 'Bobby', 'Steph', 'Vic', 'Shay', 'Omar', 'Hailey', 'Rob'];
  var CROWD_L = ['Hoops', 'Buckets', 'Ball', 'Swish', 'Fan', 'Szn', 'Takes', 'Courtside', 'Hooper', 'Brick', 'Splash', 'Dunks', 'Kicks', 'Bench', 'Glass',
    'Smith', 'Jones', 'Davis', 'Brown', 'Lee', 'Garcia', 'Wright', 'Miller', 'Harris', 'Clark', 'Lewis', 'Walker', 'Young', 'King', 'Moore'];
  function crowdAcct(st, n) {
    n = Math.abs(+n || 0);
    var f = CROWD_F[n % CROWD_F.length], l = CROWD_L[Math.floor(n / 7) % CROWD_L.length], k = Math.floor(n / 11) % 6, d = n % 100;
    var name = k === 4 ? f + ' ' + l + ' 🏀' : k === 5 ? f.toLowerCase() : f + ' ' + l;
    var handle = [f + l + d, f.toLowerCase() + '_' + l.toLowerCase(), 'its' + f + l, f + '_' + d + 'x', l + 'By' + f, f.toLowerCase() + l.toLowerCase() + (1990 + d % 20)][k];
    var T = st.league.teams[n % st.league.teams.length];
    return { id: 'x:' + n, name: name, handle: clean(handle), tier: 'fan', ver: null, fol: 40 + hash('x' + n) % 3000,
      av: { k: 'face', seed: 20000 + n, kit: T ? T.primary : '#3d3870', fem: /Tasha|Bri|Nia|Ash|Kayla|Jess|Lex|Imani|Auntie|Keisha|Monique|Steph|Shay|Hailey/.test(f) ? 1 : 0, older: /Uncle|Auntie|Coach/.test(f) ? 1 : 0 },
      color: T ? T.primary : '#9d97c9', tid: T ? T.id : null, fan: 'crowd', bio: T ? T.city + ' ' + T.name + ' fan. Opinions are my own.' : 'Hoops fan.' };
  }
  var CROWD = {
    pos: ['LETS GOOO 🔥', 'HIM 🐐', 'proud of you fr', '🔥🔥🔥', 'my favorite player', 'we ride 🫡', 'that\'s my guy', 'keep cooking 🧑‍🍳', 'future MVP no cap', 'been here since day 1',
      '💯💯', 'he\'s so humble 😭', 'the {Tn} got a real one', 'W human', 'follow me back 🥺', 'sign my jersey pls 🙏', 'the realest in the league', 'GOAT talk', 'my son wants to be you',
      'the {Tn} won the draft fr', 'love this energy', 'this man is HIM', 'notifs on 🔔', 'can\'t wait for the next one', 'you inspire me bro', 'stay humble king 👑', 'best player on the {Tn} and it\'s not close',
      '🙌🙌', 'that\'s what we like to see', 'the league is in trouble', 'he\'s only getting better', 'BIG {First}', '{First} szn', 'he just like me fr', 'we need more of this', '❤️🏀'],
    brag: ['HE SAID IT 😂', 'humble yourself 😭', 'the confidence 😭😭', 'cocky but he can back it up', 'ok mr big shot 😂', 'bro chose violence', 'screenshot taken 📸', 'they gon remember this',
      'talk your talk 🔥', 'arrogant and I love it', 'he\'s not wrong tho', 'the {Opp} fans are SEETHING', 'bulletin board material 📌', 'this is gonna age either great or terrible', 'say it louder 🗣️',
      'ego check incoming', 'love the swag', 'kill em with confidence', '😤😤', 'he really posted that'],
    loss: ['we got you next time', 'keep your head up 🙏', 'not your fault', 'it\'s a long season', 'the refs tho 🙄', 'bounce back szn', 'trade the bench not you', 'still my guy', 'gotta be better tbh',
      'we move', 'one game don\'t define you', 'next one\'s a W', 'accountability. respect.', 'that\'s a leader right there', 'appreciate you owning it', 'it happens 🤷', 'the defense tho 😬', 'rest up 🙏',
      'shake it off', 'lock in for the next one 🔒'],
    hype: ['GAME DAYYY', 'LETS GOOOO 🗣️', '🗣️🗣️🗣️', 'I\'m tuned in 📺', 'we outside', 'drop 40 tonight', 'manifesting a W 🙏', 'ENERGY 🔥', 'can\'t wait', 'got my jersey on already',
      'let\'s get this W', 'pop off tonight', '{Tn} by 20', 'I\'ll be there 🎟️', 'lock in 🔒', 'bring the energy', 'section 112 is ready', 'it\'s a {Tn} night'],
    joke: ['😭😭😭', '💀💀', 'I CAN\'T', 'he\'s so unserious', 'funniest man in the league', 'stop 😂', 'why is this so real', 'bro needs a podcast', 'not you exposing the team 😭', 'LMAOOO',
      'this the content I\'m here for', 'I\'m crying', 'he\'s a menace 😂', 'the {Tn} locker room must be a movie', 'more of this please', 'protect this man at all costs', '😂😂😂', 'ain\'t no way'],
    mood: ['same bro', 'real', 'take care of yourself 🙏', 'this hit', 'felt', 'go to sleep 😭', 'we love you', 'relatable', 'rest up king', 'needed this', 'mood fr', 'facts', 'protect your peace 🙏',
      'appreciate you being real', 'you good bro?', 'sending love ❤️', 'that\'s the life', 'living the dream'],
    hot: ['RATIO', 'worst take ever', 'facts tho', 'he\'s not wrong 👀', 'deleting this in 5 min', 'bold', 'the media gonna eat this up', 'we\'ll see in April', 'this man has no fear', 'nahhh 😭',
      'he really said it', 'respect the honesty', 'DYNAMITE gonna have a field day', 'agree 100%', 'disagree completely', 'this is why I follow him', 'can\'t believe he posted this 😂', 'he\'s cooking the whole league',
      '🍿🍿🍿', 'say less'],
    myst: ['??', 'what does this mean', 'he\'s leaving.', 'explain 😭', '👀👀', 'NOOO don\'t do this', 'cryptic king', 'somebody check on him', 'the period is crazy', 'I\'m not ready',
      'he knows something', 'decoding this rn 🕵️', 'this means trade', 'nah he\'s just trolling', 'stop playing with my emotions', 'blink twice if you\'re okay', 'what happened 😭', 'oh no'],
    hate: ['overrated', 'mid', 'who?', 'he\'s ok I guess', 'stat padder', 'wait till the playoffs', 'not that good', 'ratio + you fell off', 'can\'t guard a chair', 'system player',
      'nobody asked', 'hype train about to crash', 'all talk', 'still waiting on the breakout', 'L', 'free throws tho 🧱']
  };
  var KIND_CROWD = { humble: 'pos', win: 'pos', big: 'pos', support: 'hype', hype: 'hype', gameday: 'hype', bloat: 'brag', onme: 'loss', quiet: 'loss', moveon: 'loss', laugh: 'joke',
    mood: 'mood', hot: 'hot', myst: 'myst', cryptic: 'myst', thanks: 'pos', newcity: 'pos', signed: 'pos', summer: 'pos' };
  // players (you and everyone else): 8 at 25K followers, +4 every time the following doubles, never under 8, up to 45
  function playerScale(f) { return Math.min(45, Math.max(8, 8 + Math.round(4 * Math.log(Math.max(1, f) / 25000) / Math.LN2))); }
  function crowdTarget(st) {   // yours: the player scale; The Chosen One at least 25
    var P = st.player;
    return Math.max(P.origin === 'c_chosen' ? 25 : 8, playerScale(P.fans || 0));
  }
  // everyone else: by the account's followers (a 500-follower fan gets one now and then, a 3M star a dozen or more)
  function crowdFor(C, p, ac) {
    if (ac && ac.tier === 'player') return Math.max(0, playerScale(ac.fol || 0) + C.R.int(0, 4) - (p.rep ? p.rep.length : 0));   // same scale as yours
    var f = Math.max(10, (ac && ac.fol) || 1000), mag = p._mag || 1;
    var n = 3.2 * Math.log(f) / Math.LN10 - 9;
    n = n * (0.8 + 0.3 * Math.min(3, mag)) + C.R.f() * 2.2 - 0.6;
    if (p.ab && p.ab.indexOf('me') >= 0) n += 3;
    n = Math.max(0, Math.round(n));
    return p.tm ? Math.min(4, n) : Math.min(24, n);
  }

  // ---- v34.2 (Shine): most of the crowd writes real comments, built from real facts; the one-liners are filler
  var REAL = {
    mine: ['{City} hasn\'t had a player like this in years. Enjoy it, people.', 'Every time I watch the {Tn} I\'m watching {First}. That\'s the whole reason I\'m on this app.',
      'Not gonna lie, I doubted the pick on draft night. I was wrong. Big time.', '{recW} with this roster is impressive. Front office needs to get him some help.',
      'My little brother has your jersey and won\'t take it off. He wore it to church on Sunday.', 'Been a {Tn} fan for 20 years. Most fun I\'ve had watching this team in a long time.',
      '{ppg} a game this season and people still act like he\'s a role player. Watch the games.', '{ppg} points, {rpg} boards, {apg} assists a night. Put some respect on it.',
      'Next up the {Next}. Need the same energy, we can\'t give games away.', '{Mate} and {First} together is the future of this franchise. Lock both of them up.',
      'Coach {Co} needs to run more stuff for him in the fourth. Every time he gets the ball something good happens.'],
    pos: ['{pts} tonight and he made it look easy. That\'s not a fluke anymore.', 'Love that he credits the team. {Mate} did a lot of the dirty work tonight too.',
      'That win over the {Opp} was big. We\'re {rec} now and the schedule gets tougher.', 'I was at the game tonight. Building was shaking in the fourth. Best atmosphere all year.',
      'Humble after a win like that? That\'s how you know he\'s built different. Now do it again against the {Next}.', 'The {Opp} had no answer for him. {pts} and they still couldn\'t figure it out.'],
    brag: ['Okay, he\'s allowed to talk after {pts}. The {Opp} fans are about to be in these replies.', 'Cocky? Maybe. But {ppg} a game says he can back it up.',
      'I love the confidence, but the {Next} are going to see this and play angry. Lock in.', 'This is going on the {Opp} bulletin board for sure. Good. Beat them again.',
      'Talk is cheap but {pts} points isn\'t. Let him cook.'],
    loss: ['Not on you. The {Opp} just had more tonight. We\'re still {rec}, relax everybody.', 'He had {pts} tonight. The rest of the team needs to show up too.',
      'Coach {Co} has to fix the rotations. We can\'t keep losing games like this.', '{rec} isn\'t where we want to be, but it\'s a long season. Next up the {Next}.',
      'This is why he\'s the leader of this team. Owns it every time. Now go get the {Next}.', 'Respect for owning it. That\'s more than I can say for half this roster.',
      'The defense in the second half was the problem, not him. Watch the tape.'],
    hype: ['I\'ll be there with my son tonight, his first game ever. Please hit a three for him 🙏', 'We need this one. {rec} and every game matters from here on out.',
      'The {Next} have been playing well lately, so don\'t sleep on them. Come out aggressive early.', 'Tickets bought. Bringing the whole group chat. {Tn} by double digits.',
      'Already got my jersey on at work. My boss is a {Next} fan, so this one is personal.', 'If he gets going early the {Next} are in trouble. Let\'s go {Tn}.'],
    joke: ['The fact that {Mate} hasn\'t responded yet means it\'s 100% true 😭', 'This team chemistry is why we\'re {rec}. Keep these coming.',
      'Coach {Co} is going to see this at practice tomorrow and make you run 😂', 'I need a full documentary on this {Tn} locker room. I\'d watch every episode.',
      '{Mate} is going to wake up to this and I hope he responds 😂'],
    mood: ['Appreciate you being real with us. A lot of players never show this side.', '{City} loves you, man. Take care of yourself, the season is long.',
      'Go to bed, we have the {Next} coming up 😭 but for real, rest up.', 'This is why he\'s my favorite player. Feels like a normal person, just really good at basketball.',
      'People forget these guys are human too. Take care of yourself first.'],
    hot: ['The {X} are {xrec} though. I get the point, but that\'s a tough argument to make right now.', 'He\'s not wrong. Watch their last few games, the record doesn\'t tell the whole story.',
      'Deacon is going to read this on DYNAMITE and I can\'t wait.', 'This is the kind of stuff that ends up on a bulletin board. Better win the next one.',
      'Bold take from a guy averaging {ppg}. I respect it, but now you have to back it up.', 'Half the league is going to see this and the other half is going to screenshot it.'],
    myst: ['Bro posted a period during the season. I\'m not okay.', 'Last time a player posted like this he was gone a week later. Somebody please explain.',
      'I refuse to believe he\'s leaving. {Tn} for life, right? Right??', 'Front office needs to call him right now. Whatever it is, fix it.',
      'Could be nothing. Could be everything. Either way I\'m refreshing this all night.'],
    hate: ['{ppg} a game. Let\'s see him do that in the playoffs.', 'Wait until he plays a real defense. The {Next} will show us.', 'Everybody hyping him up like he\'s won a ring already. Relax.',
      'He\'s fine. Not a star. People need to calm down.']
  };
  function crowdFacts(st, p, ac) {
    var S = SimM(), w = mem(st), P = st.player, T = S.myTeam(st), m = {}, L = w.my.last, C0 = { S: S, st: st };
    if (T) { m.Tn = T.name; m.City = T.city; m.rec = recStr(C0, T.id); var rr = rankMap(C0)[T.id]; if (rr && rr.w > rr.l) m.recW = m.rec;   // v84: "impressive with this roster" only fits a winning record
       if (T.coach) m.Co = sur(T.coach.name); var mates = T.roster.slice().sort(function (a, b) { return b.ovr - a.ovr; }); if (mates[0]) m.Mate = first(mates[0].name); }
    m.First = first(P.name);
    var av = S.seasonAvg(st, { isMe: true }); if (av && av.pts != null && av.g >= 3) { m.ppg = f1(av.pts); m.rpg = f1(av.reb); m.apg = f1(av.ast); }
    if (L && +String(L.key).split(':')[0] === st.season) { if (L.pts != null) m.pts = L.pts; var O = S.team(st, L.opp); if (O) m.Opp = O.name; }
    var g = st.phase !== 'offseason' ? S.nextGame(st) : null; if (g && g.opp) m.Next = g.opp.name;
    var ht = w.my.ht; if (p.a === 'me' && ht && ht.tid) { var X = S.team(st, ht.tid); if (X) { m.X = X.name; m.xrec = recStr(C0, X.id); } }
    if (ac && ac.pid) { var pl = findAnyP(st, ac.pid); if (pl) { m.AName = pl.name; m.AFirst = first(pl.name); var pa = S.seasonAvg(st, pl); if (pa && pa.pts != null && pa.g >= 3) m.appg = f1(pa.pts); } }
    if (ac && ac.tid != null) { var AT = S.team(st, ac.tid); if (AT) { m.ATn = AT.name; m.arec = recStr(C0, AT.id); } }
    if (m.rec === '0-0') delete m.rec; if (m.arec === '0-0') delete m.arec; if (m.xrec === '0-0') delete m.xrec;   // no records before the first game
    return m;
  }
  function realLine(R, pools, m, have) {
    var all = []; pools.forEach(function (k) { (REAL[k] || []).forEach(function (t) { all.push(t); }); });
    all = R.shuffle(all);
    for (var i = 0; i < all.length; i++) {
      var t = fill(all[i], m);
      if (/\{\w+\}/.test(t) || have[t]) continue;
      return t;
    }
    return null;
  }
  function realPools(p, ac, ctx) {   // your own posts (everyone else's: 02d-rx.js)
    return ({ pos: ['pos', 'mine'], brag: ['brag', 'mine'], loss: ['loss'], hype: ['hype', 'mine'], joke: ['joke', 'mine'], mood: ['mood', 'mine'], hot: ['hot'], myst: ['myst'] })[ctx] || ['mine'];
  }
  // add crowd replies to p until it has `want` replies; ctx picks the pool
  function crowdFill(C, p, want, ctx) {
    var st = C.st, R = C.R, P = st.player, T = SimM().myTeam(st), mine = p.a === 'me';
    p.rep = p.rep || [];
    var have = {}; p.rep.forEach(function (r) { have[r.t] = 1; });
    var hateP = mine ? Math.min(0.35, 0.06 + (P.haters || 0) / 900) : 0, pool = CROWD[ctx] || CROWD.pos;
    var opp = mem(st).my.last ? SimM().team(st, mem(st).my.last.opp) : null;
    var map = { Tn: T ? T.name : 'team', First: first(P.name), Opp: opp ? opp.name : 'other team' };
    var used = {}, n = 0, tries = 0, salt = hash(String(p.at) + ':' + p.t), ac = acct(st, p.a, p.hint), facts = crowdFacts(st, p, ac), rp = realPools(p, ac, ctx), realOut = false;
    while (p.rep.length < want && tries++ < want * 6) {
      var hater = mine && R.chance(hateP), t = null;
      if (!realOut && R.chance(0.6)) { t = realLine(R, hater ? ['hate'] : rp, facts, have); if (!t) realOut = true; }   // a real comment most of the time
      if (!t) {
        var src = hater ? CROWD.hate : (mine && ctx !== 'gen' && R.chance(0.12) ? CROWD.pos : pool);
        t = fill(R.pick(src), map);
        if (have[t]) continue;
        have[t] = 1;   // the plain line counts as used, so the same words don't show up again with an emoji on the end
        if (R.chance(0.15)) t = t + ' ' + R.pick(ctx === 'joke' || ctx === 'brag' ? ['😭', '😂', '💀'] : hater ? ['🧱', '😴', '🤡'] : ['🔥', '💯', '🙏', '‼️', '👏']);
      }
      var id = (salt + n * 7919 + R.int(0, 9999)) % 5000; if (used[id]) continue;
      used[id] = 1; have[t] = 1; n++;
      p.rep.push({ a: 'x:' + id, t: t, at: (p.at || 0) + R.int(1, mine ? 240 : 300) });
    }
    p.rep.sort(function (a, b) { return a.at - b.at; });
  }
  // called from commit for posts by others: the crowd shows up in proportion to the account's following, and answers
  // what the post is about (02d-rx.js)
  function crowdOthers(C, p, ac) {
    if (p.a === 'me') return;
    var add = crowdFor(C, p, ac); if (!add) return;
    rxFill(C, p, (p.rep ? p.rep.length : 0) + add, ac);
  }
  // ------------------------------------------------------------------ v84 (Shine): replies that fit the post
  // "A good amount of times the replies don't make sense." The crowd used to pick from one set per kind of account, so a
  // fan's "PARTY BUS IS LEAVING, Comets WIN" got the lines written for predictions ("You were wrong last time too").
  // Now every post says what it is about (o.rx: a topic, or { k: topic, w, l, p, pts, n, g }) and the crowd answers that.
  // Three layers, most specific first:
  //   1. the topic (RX): a win, a loss, a pick, a trade, a signing, an award, a film-room thread, a meme...
  //   2. who posted it (WHO): Duke gets barbecue answers, Tripp gets told to log off, Ma Ruthie gets love
  //   3. lines that fit anything from that kind of account (WHO['@tier'])
  // A post nobody tagged is read from what it carries (a score card, a trade card, an award, its hashtags, who wrote it).
  // Lines take the post's own facts: {T} {TC} {TR} the team it is about (name, city, record), {O} the other team,
  // {W} {L} {ws} {ls} {m} a final, {P} {S} {F} the player (full, last, first name), {pts} his night, {ppg} his season,
  // {n} a count. A line whose facts are missing is skipped. A {guard} with no text (cl: close game, bl: blowout, won,
  // lost, home, and any the post passes in g) keeps a line for the posts it fits.
  // 'w|' lines are said by fans of the team the post is about (or the winner), 'l|' by fans of the other team: the
  // account that says it is one whose own team matches. Rules only: nothing here names a team or a generated player.
  var RX = {
    // ---- finals and the night's numbers
    final: ['good game', 'what a game', "didn't have the {W} winning this one", 'the {W} are for real', 'the {L} need to figure it out', "the box score doesn't tell the whole story on this one",
      'watched the whole thing. the {W} wanted it more', 'thanks for the update, I fell asleep at the half', 'that fourth quarter 😳', '{W} {ws}, {L} {ls}. about what I expected', 'both teams played hard',
      '{cl}that ending took years off my life', '{cl}game of the night', '{cl}one possession either way. great game', '{cl}my heart rate is still up', '{bl}that was over by halftime', '{bl}{m} points. yikes',
      '{bl}the {L} did not get off the bus', '{bl}statement win for the {W}', 'the standings just got interesting', "who had {ws}-{ls} on their card? nobody",
      'w|LETS GO {W} 🔥', 'w|{W} basketball baby', 'w|another one for the {W}', "w|we're so back", "w|told y'all the {W} were good", 'w|sleep well tonight, {W} fans', 'w|easy work', 'w|say something now, {L} fans', 'w|{cl}never in doubt (it was in doubt the whole time)', 'w|{bl}we could have named the score',
      'l|pain', "l|I don't want to talk about it", 'l|we gave that one away', 'l|{L} fans, we go again I guess', 'l|refs were bad but we were worse', 'l|same story every night with this team', 'l|burn the tape', 'l|{bl}I should have gone to bed at halftime', "l|{cl}that one's going to sting for a while", 'l|credit to the {W}, they earned it'],
    slate: ['busy night', 'thanks for the roundup', 'good slate tonight', 'some of these scores are wild', 'league pass was worth it tonight', 'I only caught one of these and I picked the wrong one', 'appreciate the scores, I fell asleep early',
      'the standings are going to look weird tomorrow', 'what a night of hoops', "can't believe that second one", 'parity is real this year', 'upsets everywhere', 'my fantasy team thanks you', 'checking this before I check my texts', 'every game mattered tonight'],
    bignight: ['{S} is different', '{pts}?? in one game??', 'he was not missing tonight', 'best player on the floor by a mile', 'put him in the MVP talk', 'I watched every bucket. it was art', 'what a performance', 'somebody guard him',
      'this is why you buy the ticket', "{S} has been doing this all year and people keep acting surprised", 'video game numbers', 'he had it going from the jump', "that's a bad man", 'appointment television', '{pts} looks easy when he does it',
      'special player', 'I need the highlights immediately', 'tough shot after tough shot', 'he needs more national TV games', "he's averaging {ppg} and tonight was still a surprise", 'box score of the night', "you can't teach that",
      '{won}the {O} had no answer', '{won}the {O} tried three different defenders. none of them worked', '{lost}{pts} and they still lost. get this man some help', '{lost}wasted a masterpiece', '{lost}he did everything he could',
      '{td}triple-doubles are hard and he makes them look routine', '{td}filled up every column', '{td}the rebounds are the part that impresses me',
      "w|THAT'S OUR GUY 🔥", 'w|the {T} have a superstar', 'w|never trade this man', 'w|build the statue', 'w|I will never take watching him for granted', 'w|{T} fans, we are spoiled',
      'l|we really let him do that to us', 'l|nobody on our roster can guard him', "l|I'm not mad, I'm impressed. ok I'm a little mad", 'l|double him. please. once'],
    // ---- what fans post after their team's game
    fanwin: ['happy for the {T} fans tonight', 'the {T} fans are loud tonight 😂', "relax, it's one game 😂", "act like you've been there before", "good win, I'll give you that", 'enjoy it', 'this is what being a fan is about',
      "w|WE'RE SO BACK", "w|LET'S GOOO 🔥", 'w|what a win', "w|I'm with you 🔥", 'w|this team, man', 'w|one of us!!', 'w|same energy over here', 'w|yelling in my living room right now', 'w|my neighbors hate me tonight',
      "w|that's what I'm talking about", 'w|never doubted them', 'w|{T} basketball 🔥', 'w|say it louder', "w|we're not losing again this year (we will)", 'w|what a night to be a {T} fan', 'w|{TR} and feeling great',
      'w|best fan base in the league', 'w|I needed that win more than the team did', 'w|the vibes are immaculate',
      "l|it was one game. calm down", 'l|you beat us ONCE', 'l|enjoy it while it lasts', 'l|see you in the rematch', "l|we'll remember this one", 'l|ok ok. good game'],
    fanloss: ['tough night for the {T}', 'it happens to everybody', 'the {T} will be fine', "it's a long season", 'been there. it gets better',
      'w|I feel this', 'w|same', 'w|pain', "w|we'll be okay", "w|it's one game, breathe", 'w|hang in there', 'w|I turned it off in the third', 'w|this team is going to give me gray hair', 'w|we go again',
      'w|I have been hurt before but this one stung', "w|couldn't have said it better", 'w|at least we have each other', "w|they'll figure it out", 'w|not even mad anymore, just tired', 'w|chin up', 'w|I need a hug and a rebounder',
      'w|next game is a must win. I say that every game', 'w|{TR}. it could be worse. it could also be a lot better',
      'l|thanks for stopping by 😌', 'l|good game though', 'l|the {O} say hello', 'l|we enjoyed that one', 'l|see you next time 👋'],
    gripe: ["he's got a point", 'a bit dramatic', 'somebody had to say it', "I'm with you on this", "it's one game", 'the rotations have been strange all year', 'the roster is the problem, not the coach', 'be careful what you wish for',
      'who would you even replace them with?', 'this fan base, man 😂', 'not wrong', 'said what the rest of us were thinking', 'the front office reads these, keep going', 'firing people is not a game plan',
      'w|I agree and I hate that I agree', 'w|we deserve better than this', 'w|every. single. night.', 'w|give it ten more games', 'w|I have been saying this since October',
      'l|your team is fine. try rooting for mine'],
    troll: ['😂😂', 'rent free', 'you love to see it', 'worry about your own team', 'the obsession is real', 'this rivalry is the best thing on this app', 'petty. I love it', "y'all are both mid, relax", 'the pettiness is unmatched',
      'somebody is having a good night', 'living for the drama 🍿',
      'w|never gets old', 'w|best part of my night', 'w|their fans went quiet real fast', 'w|check on them 😂', 'w|a win for us and a loss for them. perfect night',
      'l|we live in your head', 'l|talk to me when you win something', 'l|screenshotting this for the next time you lose', "l|your team lost last week. sit down", "l|ok that one's fair", "l|we'll see you soon", 'l|all this energy for another team. interesting'],
    stan: ['we know, we know 😂', "he was good tonight, I'll give you that", 'you say this every night', 'not wrong tonight', 'this account never sleeps', 'the dedication is impressive', '{S} should be paying you',
      'does {S} know you exist?', 'best player in the world is a lot', "he's top five at least", 'okay he did go off', 'the stans are loud tonight', 'calm down', 'I respect the commitment', 'for once I agree with you',
      'most loyal account on the app', 'a fan account with the notifications on. respect', '{S} is good. you are a lot. both things are true'],
    // ---- opinions about a player, a team, a night
    praise: ["he's right about {S}", 'finally somebody said it', '{S} is the truth', 'been saying this since last year', 'put some respect on {S}', 'facts. watch the games', "okay, let's not get carried away",
      "one good night and everybody's crowning him", "slow down. it's a long season", "he's good, but let's see it in the playoffs", 'agreed 100%', "best take you've had all year", '{S} is averaging {ppg}. the numbers back it up',
      'underrated no more', 'the league is on notice', "I'll co-sign this", 'this is the correct opinion', "you're late. some of us knew", 'top 10 player. I said what I said', 'a little early for this, no?',
      'he makes it look too easy', 'the eye test and the numbers agree for once', 'give him the respect now so we can skip the apologies later',
      'w|we know what we have in {S}', "w|{T} fans have been telling y'all", "w|he's ours and you can't have him"],
    roast: ['one bad game, relax', 'leave {S} alone 😭', "he's not wrong though", 'everybody has an off night', "you'd never say this to his face", 'harsh but fair', 'harsh', "he's been struggling for a while, honestly",
      'delete this before he drops 40 on somebody', 'the disrespect is crazy', "he'll bounce back", 'bookmarking this for when he goes off next game', 'I mean... the numbers are the numbers', 'said what everybody was thinking',
      "cold take. he's a good player", 'somebody had to say it', 'low blow 😂', 'too far', 'fair criticism. accountability matters', 'this is going on his bulletin board', "he's still averaging {ppg}. relax",
      'w|not my guy 😤', 'w|we still ride with {S}', 'w|ok but he really has been bad lately', "w|he'll answer this on the court"],
    overrated: ['leave {S} alone 😭', "he's not wrong though", "you'd never say this to his face", 'the disrespect is crazy', 'this is going on his bulletin board', 'hater behavior', "he's averaging {ppg}. relax",
      'overrated is crazy', 'watch the games', 'somebody had to say it', 'the numbers say otherwise', '{S} lives rent free in your head', 'bookmarking this for the playoffs', "cold take. he's a good player",
      'wait until he drops 40 on your favorite team', 'a little harsh, a little true', 'this is why players mute this app', 'I see the point. I still want him on my team', 'efficiency matters. fair',
      'w|not my guy 😤', 'w|we still ride with {S}', "w|he'll answer this on the court", 'w|keep his name out of your mouth'],
    take: ['agree', 'hard disagree', 'fair point', 'I see it', 'not sure about this one', 'you might be onto something', "this is a take, I'll give you that", 'interesting', "couldn't have said it better", "couldn't disagree more",
      'half right', 'bold', 'co-sign', 'needed to be said', "where's the lie", 'respectfully, no', 'I go back and forth on this', 'the replies are going to be a mess', 'saving this', '🍿', 'said with a whole chest',
      "who's going to tell them", 'this is going to start an argument in my group chat', "I was ready to disagree and now I can't", 'nuance on this app? never'],
    blowout: ['embarrassing', 'they quit in the third', 'that was hard to watch', 'burn the tape', 'the {W} are scary when they play like that', "it's one game, relax", 'effort problem, for sure',
      'somebody in that locker room needs to say something', 'you can lose. you cannot lose like that', 'the schedule had this as a normal game. it was not', 'a wake-up call, hopefully',
      'l|we deserved every word of this', 'l|I turned it off at halftime', 'l|no excuses', 'l|I paid for parking for that',
      'w|we made a statement tonight', "w|could've been worse 😌", 'w|that was fun from start to finish'],
    upset: ['did NOT see that coming', "that's why they play the games", 'upset of the week', 'any given night', 'credit to the {W}, they earned it', 'trap game', 'the {L} overlooked them', 'my parlay 😭',
      'nobody had this one', 'the {W} played like they had nothing to lose', 'this league is impossible to predict',
      'w|nobody believed in us', 'w|WE BELIEVED', "w|put some respect on the {W}",
      'l|inexcusable loss', 'l|we played down to the competition again', "l|that's the kind of loss that costs you a seed"],
    streakW: ["they're for real", 'nobody wants to play them right now', "hot stretch or the real thing? we'll find out", 'the schedule has been soft though', 'pay attention, people', 'best team nobody talks about',
      'call me when they beat a contender', 'winning is a habit', 'confidence is a scary thing', 'the league is on notice',
      "w|we don't lose anymore", "w|told y'all", 'w|{n} straight and counting', 'w|this is the most fun I have had as a {T} fan', "w|don't jinx it. nobody say anything"],
    streakL: ["it's getting ugly", 'something has to change', "they'll snap out of it", 'rock bottom yet?', "the schedule doesn't get easier", 'tough stretch, it happens', 'somebody call a players-only meeting',
      'one win changes the whole mood', 'the losing has to be wearing on that locker room',
      "w|I can't watch anymore (I'll watch)", 'w|pain', 'w|fire somebody', 'w|at least the draft pick will be good', 'w|{n} in a row. I counted every one', 'w|I still love them. barely'],
    ranking: ['this list is a crime', 'solid list honestly', 'number 3 is too high', "where's my guy??", 'you change this every week', 'screenshotted, as requested', "the disrespect to whoever's next on the list",
      "swap 2 and 4 and we're good", 'engagement bait and I fell for it', 'top 2 are right, the rest is chaos', 'no notes', 'I have notes', 'recency bias: the list', 'new list by Friday, guaranteed',
      'who hurt you', 'my list is better and I have never watched a game', 'the top spot is not up for debate'],
    leaders: ['the scoring race is tight', 'that top three is ridiculous', 'appreciate these updates', 'my guy is climbing', 'no way that holds up all season', 'saving this', "the assist leader doesn't get enough credit",
      'rebounds are about effort. respect', 'totals are nice, efficiency is nicer', 'some names on here I did not expect', 'the race for the scoring title is going to be fun'],
    proj: ['the model hates my team, as usual', "models don't watch the games", 'saving this for April', 'the nerds have spoken', 'interesting top tier', 'I trust the spreadsheet', 'projections in October are horoscopes',
      "can't wait for this to be wrong", 'the model likes a team more than I do too', 'put my team in the top tier, coward'],
    rivalry: ['best rivalry in the league right now', "I'd watch these two play every night", 'neither one backs down', 'this is good for the league', "they don't like each other and I love it", 'circle the next one',
      'give me seven games of this', 'box office', '🍿', 'the series is closer than the numbers say', 'this is what the league has been missing', 'must-see every time',
      "every game between them is a movie", "they bring out the best in each other", "I need a playoff series from these two", "somebody is always mad after these games", "this is personal now",
      "the handshake line is going to be short", "there's history between these two", "it means more when it's these two", "put this on every holiday", "best theater in sports",
      "no love lost", "run it back tomorrow, I don't care", "the trash talk alone is worth the ticket", "you can feel it through the screen", "both fanbases need to breathe"],
    // ---- picks and locks
    pick: ['bold. saving this for later', "cooking or cooked, we'll find out soon", 'respect for putting your name on it', 'you were wrong last time too, just saying', 'honestly not a crazy pick', 'not sure about this one, but I see the case',
      "we'll see", 'screenshotted', 'come back to this in a week', "I'm tailing", "I'm fading this so hard", 'this is going to age badly', 'or it ages great. no in-between', 'put it on the record', 'remind me tomorrow',
      'I like it', 'no chance', 'famous last words', 'jinxed it', 'every year you say this 😂', 'agree with this one. hard to argue'],
    lock: ['+pick', "Larry said lock, so I'm taking the other side", 'the lock has never once been a lock', "hammering it. if this loses I'm blocking you", 'last lock cost me my lunch money', 'fade Larry is the only strategy that works',
      "tailing. don't let me down", 'not financial advice, he says 😂', 'you said that about the last one', 'my wallet is scared', 'in Larry we trust (we should not)', 'the confidence is the scary part'],
    lockhit: ['bow accepted', 'never doubted you (I doubted you)', 'CASHED 💰', 'Larry is on a heater', 'even a broken clock', "I faded you. I'm sorry. I'm broke", 'run it back tomorrow', "dinner's on Larry",
      'ok that one was a lock', 'put some respect on the record', "tailed and I'm eating tonight", 'the receipts are real', "don't get cocky"],
    lockmiss: ['fade Larry stays undefeated', 'lock of the night 💀', "I tailed. I'm unfollowing", 'blaming the refs again, huh', 'the lock is never a lock', 'you owe me twenty dollars', 'receipts posted, pain delivered 😭',
      "tomorrow's another day, Larry", "I faded you and I've never been richer", 'respect for posting the L', "at least he's honest about it", '"not financial advice" was right'],
    pickhit: ['credit where it is due', 'he called it', 'even a broken clock', 'ok, you got one', 'the victory lap is longer than the take', 'one for one. calm down', 'put it on the fridge', 'I hate that this was right',
      "receipts were kept", "put some respect on the prediction", "he's going to bring this up for a year", "lucky or good? yes", "the reply guys are quiet today",
      "saw it coming too, for the record", "called it. no notes", "the take aged like wine", "ok, I'll listen next time", "never bringing up the misses though, huh",
      "frame it", "you were right and I'm annoyed", "now do it again"],
    pickmiss: ['aged like milk 🥛', 'and there it is', 'who could have seen this coming (everybody)', 'the take did not hit', 'respect for owning it', 'delete the take, keep the lesson', 'never in doubt 😂', 'back to the drawing board'],
    titlepick: ['+pick', 'chalk', 'they said that last year too', "I've got somebody else", 'homer pick', 'jinxed them', 'ask me again in April', 'w|🏆 loading', "w|don't jinx us", 'safe pick, but probably right', 'the favorite never wins. watch'],
    // ---- team accounts
    teamwin: ['good win', "that's a quality win", 'they looked sharp tonight', 'the {T} are fun this year', 'congrats, good game', 'legit team',
      "w|LET'S GOOO 🔥", 'w|another one', "w|that's a dub", 'w|love this team', "w|we're so back", 'w|W. on to the next', 'w|keep stacking wins', 'w|proud of this group', 'w|never in doubt (it was in doubt)',
      'w|this team is special', 'w|best night of my week', 'w|I was there tonight. building was loud', 'w|{TR} and climbing', 'w|{S} was unreal tonight', 'w|admin is having the time of their life',
      'w|winning cures everything', 'w|needed that one', 'w|start planning the parade (kidding) (not kidding)', 'w|put {S} on the poster',
      "l|enjoy it. we'll see you again", 'l|we gave you that one', 'l|ok, you got us. good game', 'l|wait until we are healthy'],
    teamloss: ['tough one', 'on to the next', 'it happens', 'good fight',
      'w|we go again', 'w|shake it off', 'w|not our night', 'w|pain', "w|we'll bounce back", 'w|long season. heads up', "w|I don't want to talk about it either", 'w|burn the tape', 'w|at least {S} showed up',
      "w|the effort was there. the shots weren't", 'w|second half was rough', 'w|can we get some defense, please', 'w|still love this team', "w|I'm not mad. just disappointed", 'w|same problems every night',
      'w|turn the page', "w|{TR} isn't the end of the world", "w|admin doesn't deserve this", "w|see you next game. I'll be there", 'w|rough',
      'l|thanks for the W', 'l|good game. better luck next time', 'l|the {O} were too much tonight', 'l|we do this every time 😌'],
    gameday: ['should be a fun one', 'good matchup', "I'll have this one on", 'circled this one on the schedule',
      "w|LET'S GO", 'w|game day 🔥', 'w|we need this one', "w|I'll be there", 'w|got my jersey on already', 'w|big one tonight', 'w|take care of business', 'w|lock in', 'w|W incoming', "w|can't wait",
      'w|counting down the hours at work', 'w|the {O} are no joke. come ready', 'w|beat the {O}', 'w|whole family is watching tonight', 'w|calling it now, we win by 10', "w|tip-off can't come soon enough",
      'w|energy from the jump tonight', 'w|tonight feels like a W', 'w|{home}protect the building', 'w|{away}steal one on the road',
      'l|see you tonight 😈', "l|good luck. you'll need it", 'l|{O} by double digits'],
    t_allstar: ['deserved ⭐', 'congrats {S}!', 'first of many', 'about time', 'put some respect on his name', 'the league finally noticed', 'earned it', 'w|OUR ALL-STAR ⭐', 'w|never a doubt', 'w|pay that man', 'w|{TC} is proud'],
    clinch: ['congrats. tough out in the first round', 'nobody wants to see them in a series', "see y'all in the first round", 'good luck in the bracket',
      'w|PLAYOFFS BABY 🏆', "w|we're in!!", "w|job's not finished", 'w|now go win a series', 'w|I already took the days off work', 'w|playoff tickets secured', 'w|this team earned it', 'w|been waiting all year for this'],
    seasonover: ['good season', "they'll be back", 'tough ending, good year',
      'w|thank you for the season', "w|we'll be back", 'w|next year is our year', 'w|proud of this group', 'w|it hurt but I loved every minute', 'w|big summer ahead', 'w|front office, your move', 'w|see you in October',
      'w|already counting down to opening night', 'w|we need changes this summer', 'w|this one stings', 'w|thank YOU, admin'],
    champs: ['congratulations 🏆', 'deserved', 'best team all year', 'what a run', 'champions. nothing else to say', 'the parade is going to be crazy', 'history made', 'hate to see it (congrats)', 'dynasty loading?',
      'salute to the champs', 'they earned every bit of it',
      'w|WE DID IT 🏆🏆🏆', "w|I'M CRYING", 'w|CHAMPIONS!!!', 'w|parade plans: made', 'w|I waited my whole life for this', 'w|never doubted this team', 'w|calling in sick tomorrow', 'w|{TC} is never sleeping tonight',
      "the best team won. simple", "banner season", "that's how you finish", "they were built for this", "rings last forever",
      "the whole league chased them all year", "what a finals", "respect to the champs", "enjoy it. it's hard to do", "next year starts tomorrow for everybody else",
      "w|hang the banner", "w|this team is forever", "w|best day of my life"],
    t_welcome: ['welcome!', 'good pickup', "he's going to love it there", 'big addition', 'nice move', 'w|welcome to {TC} 🔥', 'w|glad to have you, {S}', "w|let's get to work", 'w|jersey ordered', 'w|the fit is perfect', 'w|front office did something!'],
    t_thanks: ['class act', 'classy post', 'the business side is brutal', 'gave everything to that city', 'w|thank you, {S} 🫡', 'w|forever one of ours', 'w|this one hurts', 'w|always welcome back', 'w|going to miss him', 'w|my favorite player on the team. gutted'],
    mediaday: ['the fits though', 'looking good', 'new season, new hope', 'somebody got taller over the summer', "I've already picked my favorite photo", 'ready for the season', 'media day energy is undefeated', 'w|this is our year', 'w|I have missed these guys'],
    // ---- news
    trade: ['WOW', 'did not see that coming', 'who won this trade?', 'this league never sleeps', 'I like it for both sides', "somebody got fleeced and I can't tell who", 'trade grades when?', 'this league is a soap opera',
      'my timeline just exploded', "that's a real basketball trade", 'need to see the picks before I judge', 'huge', 'wait, WHAT', 'the group chat is on fire', 'I refreshed at the perfect time', 'both teams needed a change',
      'w|I love this for us', 'w|we got our guy', 'w|not sure how I feel about this one', 'w|we gave up too much', 'w|front office is cooking',
      'l|going to miss him. good luck over there', 'l|ok, I can live with that return', 'l|why would we do this', 'l|front office is cooked'],
    tradetake: ['fair grade', 'I had it the other way', 'ask me in two years', 'nobody wins a trade on day one', 'this is the right read', 'too early to call it', 'best player in the deal wins the deal. simple',
      'trade grades are astrology for sports fans', 'saving this for the two-year check-in', 'both sides got what they needed', 'hard disagree', 'somebody in that front office is getting a call from the owner', 'the picks decide it'],
    signing: ['good pickup', 'solid signing', "that's a lot of money", 'overpay', 'bargain if he stays healthy', 'the {T} needed that', 'did not have him going there', 'good fit', "he's going to love it there", 'interesting move',
      'the rich get richer', 'free agency never disappoints', 'is that a fair price? genuinely asking', 'they got their guy', 'this changes the race a little', 'happy for {S}. he earned that bag', 'smart money',
      'w|WELCOME {S} 🔥', 'w|we got one!', 'w|front office finally did something', "w|I'm buying the jersey", 'w|not sure about the price but I like the player', 'w|ok, now go get one more piece'],
    resign: ['makes sense for both sides', 'good for him', 'loyalty still exists', 'smart to keep him', 'he earned it', 'that number is fair', 'continuity matters', 'no drama. love it',
      'w|RUN IT BACK', 'w|never wanted him to leave', 'w|best news of the summer', "w|he's one of ours", 'w|I was sweating this one', 'w|pay the man. he earned it',
      "fair deal", "both sides win here", "the price went up every month he played", "they couldn't let him walk", "never in doubt",
      "good business", "that's market value", "stability is underrated", "the locker room wanted this", "now build around him",
      "more of this, less drama", "w|he's staying. I can breathe", "w|jersey purchase justified", "w|this is his city"],
    waive: ['tough business', 'hope he lands somewhere', "he'll get picked up fast", 'never really fit there', 'that contract aged badly', 'good luck to him', 'saw this coming', 'cold league', 'somebody will give him a shot',
      'wish him the best', "that's a lot of dead money"],
    moves: ['thanks for keeping track', 'busy day', 'some sneaky good moves in here', 'the bottom of the roster matters more than people think', 'depth wins in April', 'appreciate the list', 'I only recognize half these names',
      'front offices never sleep',
      "somebody on this list ends up mattering in May", "the tenth man moves are my favorite", "every one of these is somebody's dream coming true", "a quiet move today, a big one tomorrow", "the scouts earned their checks",
      "low-key day", "I read every one of these. I have a problem", "one of these guys is going to drop 20 on my team", "the cap sheets are getting interesting", "the two-way guys always surprise you",
      "bookmarking this", "the churn never stops", "good for those guys", "roster math is a sport of its own"],
    talks: ['this is getting messy', 'just pay the man', 'both sides will figure it out', 'not a good sign', 'agent talk', "posturing. it'll get done", 'the front office is playing with fire', "I've seen this movie before",
      'somebody blinks first. always', 'w|pay him. now', "w|I'm nervous", "w|don't mess this up"],
    tradereq: ['WOW', 'here we go', 'saw this coming', 'the {T} are in trouble', "where's he going?", 'come to my team, please', 'every contender is on the phone right now', 'this is going to drag on for months',
      'the timeline is going to be unbearable', "can't blame him, honestly", 'loyalty is dead', 'the front office did this to themselves',
      'w|NO. no no no', "w|I'm going to be sick", 'w|get a haul back at least', 'w|I blame the front office'],
    gmfire: ['had to happen', 'about time', 'long overdue', "tough business, but the results weren't there", 'the new one has a mess to clean up', 'good luck to the next person in that chair', "doesn't fix the roster though",
      'w|finally', 'w|new era', "w|I'll believe in change when I see it"],
    draftpick: ['great pick', 'reach', 'steal at that spot', 'I had him going higher', 'I had him going later', 'love the fit', 'welcome to the league, young man', 'dream come true for that kid',
      "he's going to be a problem in three years", 'the suit though 🔥', 'his family crying got me', 'trust the scouts, I guess', 'remember this pick in five years', 'draft night is the best night of the year',
      'w|WELCOME TO {TC} 🔥', 'w|we needed this', "w|not who I wanted but I'll ride with it", 'w|future of the franchise', "w|I've watched three highlight videos and I'm convinced",
      "the green room reaction was great", "the highlight tape is ridiculous", "the comparisons are getting out of hand", "he looks the part", "we'll know in three years",
      "the scouts loved his workouts", "big upside", "safe pick", "good kid from everything I've read", "time to get to work, rookie",
      "the measurements were crazy", "somebody's life just changed", "w|give him the keys", "w|jersey pre-ordered", "w|I'm talking myself into it already"],
    draftgrade: ['fair grade', 'harsh{lo}', 'grades on draft night are astrology', 'saving this for year three', 'too high{hi}', 'too low{lo}', 'I trust the Maven', 'bold grade', 'the tape will settle it', "he's going to remember this grade",
      'grading a kid before his first practice is a job, I guess',
      "she loves this pick{hi}", "a high grade from the Maven means something{hi}", "steal of the night{hi}", "the Maven is not impressed{lo}", "ouch{lo}",
      "that grade is going on his bulletin board{lo}", "right down the middle{mid}", "refreshing her page all night", "she grades fast", "come back to this in three years",
      "front offices read these. don't let them tell you otherwise", "the only draft analyst I trust", "my team's grade is next and I'm nervous", "she watched more tape than the GMs"],
    draftday: ['best night of the year', "I've done forty mock drafts", "please don't mess this up", 'trade up!', 'trade down!', 'my team is on the clock in my heart', 'got the snacks ready', "somebody's life changes tonight",
      "who goes number one?", "can't wait",
      "the green room suits are going to be something", "every pick is a franchise changer until October", "I trust our scouts (I don't trust our scouts)", "best player available. don't overthink it", "somebody is falling tonight and it's going to be a steal",
      "the handshake on stage never gets old", "the sleeper of this class goes in the second round", "take the guy who can shoot", "draft for talent, not for fit", "four years from now this board looks silly",
      "grade nothing until year three", "the lottery teams need this one", "a trade is going to break in the middle of it", "the war rooms are sweating"],
    lottery: ['tank responsibly 😂', 'embrace the tank', 'the race to the bottom is heating up', 'as a fan of one of these teams: pain', "ping pong balls don't lie", "at least there's hope in the draft", 'this is my playoffs',
      'losing with a purpose', 'the lottery is the only game we can win'],
    award: ['deserved', 'well deserved', 'congrats {S}!', 'no argument here', 'earned every bit of it', "I had somebody else, but I get it", 'put it in the trophy case', 'what a season', 'the voters got it right',
      "the voters got it wrong and I'll die on this hill", 'easy choice', 'unanimous in my book', 'history', 'salute', "{ppg} a night. yeah, that'll do it", 'hardware season 🏆',
      "w|THAT'S OUR GUY 🏆", 'w|never doubted it', 'w|{T} legend already',
      "the numbers made the case", "the race wasn't that close", "closest vote in years, I bet", "a great year for a great player", "add it to the resume",
      "the trophy looks good on him", "no surprise at all", "respect", "the next one is going to be harder"],
    allstars: ['good list', 'snubs everywhere', 'how is my guy not on here', 'the fan vote ruined it again', 'no complaints, honestly', 'somebody always gets left off', 'congrats to all of them',
      'All-Star weekend is going to be fun', 'the snub list could be its own team', 'justice for the guys left off', 'most of these are right', 'defense still not required, I see',
      "the starters are right. the reserves, we need to talk", "first-timers on the list, love to see it", "zero defense in that game and I'll watch anyway", "the conference imbalance is showing", "the coaches got the reserves right",
      "a couple of these are reputation picks", "my guy made it, so I approve", "the numbers back most of these up", "the three-point contest is the real event", "winning should count for more"],
    bracket: ["let's gooo", 'best time of the year', 'that first-round matchup is going to be a war', 'my bracket is already busted', 'upset alert somewhere in here', 'I see a sweep or two', 'the top seeds should be nervous',
      "can't wait", 'clear my schedule', "who's the dark horse?", 'this is what the whole season was for',
      "the 4-5 series is going seven", "I want every game on at once", "give me the underdog", "nobody wants that six seed", "sixteen wins. that's all it takes",
      "home court is going to matter", "I have my finals pick and I'm not sharing it", "the play-in teams are dangerous", "somebody on the top line is going home early", "two months of no sleep. worth it",
      "printing this out", "my team isn't on here and I'm fine (I'm not fine)", "chalk all the way. boring but true", "best bracket in years", "the first round is going to be chaos"],
    preview: ["can't wait", 'this is going to be good', "I'll be watching", 'popcorn ready 🍿', 'game of the week', 'who you got?', 'clear the schedule', 'must-see TV', 'calling a classic',
      "somebody's leaving that building humbled", 'this one has playoff energy',
      "set the reminder", "I've been waiting on this one", "best matchup on the board", "this is the one I circled", "somebody is getting exposed",
      "need this game right now", "the matchup inside the matchup is the fun part", "whoever wins the boards wins this", "going to be closer than people think", "this could get ugly early",
      "star against star. sign me up", "nobody is sleeping on this one", "I already know I'm staying up for it", "big game energy", "the building is going to be loud",
      "I have a bad feeling about this one", "defense decides this one", "give me overtime"],
    retire: ['legend', 'thank you for everything', 'end of an era', 'one of my favorites growing up', "the game won't be the same", 'what a career', 'respect 🫡', "I'm not crying, you are", 'grew up watching him',
      'enjoy retirement, you earned it', 'salute', 'father time is undefeated', 'I wanted one more year', 'w|forever a {T}', 'w|retire the jersey',
      "one of the real ones", "the league got better because he was in it", "a career to be proud of", "thank you for the memories", "they don't make them like him anymore",
      "a true pro from day one to the last", "hard to imagine the league without him", "the highlights are forever", "class from start to finish", "go enjoy the family",
      "coaching next? I'd watch that", "the jersey belongs in the rafters", "took care of his body and it showed", "one of the most respected guys in the league", "the young guys should study that career",
      "w|we were lucky to have him", "w|the best to ever wear that jersey, for me"],
    lastride: ['one more year!', 'the last ride 🐎', 'appreciate him while he is here', 'twenty seasons is unreal', 'I am going to at least one game this year just for him', 'a legend doing legend things', 'father time is losing this one',
      'w|one more run. for him',
      "give him the farewell tour", "every arena should stand up for him", "soak it in", "I'm buying tickets before it's too late", "he still has something left",
      "nobody deserves a send-off more", "one last run. let's make it count", "the end of something special", "I refuse to accept this", "the young guys better be taking notes",
      "still doing it at that age is unreal", "w|win one for him", "w|we'll be loud for every home game"],
    hof: ['deserved 🏛️', 'first ballot, no debate', 'legend', 'about time', 'one of the greats', 'congratulations', 'the speech is going to be emotional', 'grew up watching him', 'no-brainer', 'salute', 'w|forever one of ours',
      "an easy vote", "the resume speaks for itself", "put the plaque up", "immortal now", "a career worth celebrating",
      "the kids need to watch the old tape", "nobody argues this one", "one of the best I ever watched", "what a journey", "the Hall got better today",
      "honor well earned", "that jacket is going to look good", "legends only", "w|we watched every minute of it", "w|the best we ever had",
      "w|a banner night for the franchise"],
    fa: ['best time of the year', 'refreshing all day', 'my team better do something', 'the money is about to be insane', "who's the first domino?", 'notifications ON', "please don't overpay anybody", 'I took the day off for this',
      'chaos season', 'somebody is getting a bad contract by dinner',
      "the rumor mill is undefeated", "every agent in the league is on the phone", "my team has cap space and no plan", "I trust nothing until the ink is dry", "the first day is always the wildest",
      "role players are about to get PAID", "I need a spreadsheet for this", "the cap experts are eating today", "the quiet teams scare me most", "one signing can change everything",
      "superteam rumors in 3, 2, 1", "somebody will regret this summer by February", "who's left on the board?", "the market is moving fast"],
    deadline: ['refreshing all day', 'notifications on', 'my team better do something', "please don't trade my guy", 'chaos incoming', "I'm not getting any work done today", 'nothing ever happens (something always happens)',
      "somebody's getting fleeced today", 'buckle up',
      "the clock is ticking", "every general manager is on two phones", "buyers or sellers? pick one", "stand pat and I riot", "a blockbuster at the buzzer, please",
      "the buyout market is next", "don't sell the future for a first-round exit", "watching the wire like a hawk", "last-minute chaos is the best chaos", "somebody is packing a bag tonight",
      "the fake rumors today are elite", "my heart can't take this", "the picks are flying"],
    seasonopen: ["WE'RE BACK", 'finally', 'longest summer ever', "I've missed this", 'best day of the year', 'my team is winning it all (they are not)', "let's go", "who's taking the title?", 'clear my calendar until June',
      'basketball is back 🏀',
      "opening night is a holiday in my house", "new season, same delusion", "everybody is undefeated today", "months of stress. sign me up", "I already have the jersey on",
      "hope springs eternal", "this is the year (I say every year)", "the wait is over", "predictions are due. no take-backs", "my fantasy team is already bad",
      "can't wait to be hurt again", "time to see who put in the work this summer", "rookies, welcome to the league", "somebody is winning 60 and nobody sees it coming", "calendar marked"],
    news: ['noted', 'thanks for the update', '👀', 'interesting', 'wow', 'appreciate the update', 'the league never sleeps', 'good to know', 'huh', "didn't know that", 'keeping an eye on this', 'big if it sticks',
      'curious what happens next', 'filing this away'],
    report: ['appreciate the reporting', 'if this account reports it, it is happening', 'best in the business', 'interesting', 'this is going to matter later', 'notifications on for a reason', 'wow', 'did not see that coming',
      'makes sense, honestly', 'curious how this plays out', 'more to this story for sure', 'thanks for the update', 'keeping an eye on this', 'the front offices are busy'],
    rumor: ['source?', 'source: trust me bro', "I'll believe it when it's official", 'big if true', 'this account was wrong about the last two', 'if this is true it changes everything', 'every year the same rumors',
      'this feels real', '👀', '🍿', 'refreshing every five minutes', "don't play with my emotions", 'my sources (me) say no', "where there's smoke", 'the timeline is about to be a mess', 'agents leaking again',
      "I've been hurt by this account before", 'saving this to see how it ages', 'developing...', 'need a second source', 'my group chat is in shambles'],
    // ---- memes and the show
    meme: ['😭😭😭', '💀💀', 'LMAOOO', "I'm crying", 'this page never misses', 'accurate', 'why is this so real', 'who made this 😂', 'sending this to the group chat', 'the accuracy hurts', 'stop 😂', "ain't no way",
      "I can't breathe", "delete this (don't)", "somebody's getting fined for this", 'this app is undefeated', 'screaming', 'too soon 😭', 'not the caption 💀', 'admin needs a raise', 'I hate how accurate this is',
      'the internet stays winning', 'violation', 'this is art', 'whoever made this needs to be stopped. and also paid'],
    memeroast: ['+meme', 'leave {S} alone 😭', '{S} catching strays', "he's never living this down", 'somebody take his phone before he sees this', "he'll drop 30 next game and y'all will be quiet", 'cold-blooded',
      'the bricks though 🧱', 'w|not our guy 😭', 'w|we deserved that one'],
    show: ["I'm watching just for this", 'this show is the best thing on TV', "can't wait for the next episode", "he's never living it down", "a bet's a bet", 'pay up', 'DYNAMITE never misses', '😂😂', 'setting a reminder',
      'the desk is going to be chaos', 'best desk on television', 'I need the full clip'],
    // ---- shoes and brands
    shoedeal: ['need those', 'take my money', 'good signing for the brand', "he's going to sell a lot of shoes", 'the commercial is going to be great', 'how much though?', 'big bag 💰', 'smart move by both sides',
      "I'm a different brand guy, but respect", "when's the first colorway?", 'he earned it', 'the brand needed a face like that', 'sneaker wars are heating up', 'congrats {S}', 'my wallet is already nervous',
      'please make them in wide sizes'],
    sigshoe: ['need a pair', 'those are clean 🔥', 'instant cop', "when's the release date?", "what's the price?", 'please restock, I always miss the drop', 'the colorway is tough', 'big moment for {S}',
      'not many players get their own shoe', "I'm lining up at midnight", 'the design team cooked', 'not feeling the design, sorry', "they'll look better on foot", 'need these for my rec league (I average 4)',
      'resellers are already circling'],
    shoedrop: ['need', 'what time does it drop?', 'sold out in two minutes, watch', 'the bots are going to get them all', 'W colorway', 'adding to cart', 'my wife cannot know about this', 'size 13 gang, pray for us',
      'restock when?', 'those are clean 🔥'],
    // ---- v87 the music: a good song, a fine one, a bad one, a huge night, two rappers at each other
    song_hi: ['ok this is actually GOOD', 'why can he do everything', 'on repeat since midnight', 'the hook is stuck in my head and I live there now', 'I came to laugh and I stayed', 'who produced this??', 'that second line though', 'my mom likes it. my MOM', 'adding this to the gym playlist 🔥', 'not a basketball player song. a SONG song', 'I sent this to four people', 'the drums sound like a dryer and it WORKS'],
    song_mid: ["it's fine! it's good! it's fine", 'solid 6.5', 'the beat is carrying but ok', 'better than I expected, I expected nothing', 'I nodded twice', "I'd play it at a barbecue. quietly", 'ok but who made this beat', "it's growing on me like moss", 'not bad for a guy with a day job'],
    song_lo: ['the ball. go get the ball', 'my dog left the room', 'I want my three minutes back', 'he rhymed it with itself 😭', 'who approved this', 'the autotune quit halfway through', 'respectfully, no', 'my speakers apologized to me', "we don't talk about this one", 'the beat deserved better', "it's giving school talent show 😭"],
    song_big: ['NO WAY', "I'm screaming", 'history. actual history', 'I was here for this', 'somebody frame this', 'the whole timeline just stopped', 'I need to sit down', 'I called this. nobody believed me', '😳😳😳', 'goosebumps', 'recorded over a LAUNDROMAT by the way'],
    song_beef: ['oh it is ON 🍿', "he's not going to like that", 'somebody check on him', 'say it to his face', 'bars or it didn\'t happen', 'this is the best thing to happen all week 🍿', 'two rich men arguing. I love it here', 'the reply is going to be crazy', "don't answer him. or do. DO", 'ding ding ding 🥊', 'I picked a side and I will be insufferable'],
    film: ['this commercial goes hard', 'best ad of the year', "I've watched it five times", 'who directed this?', 'chills', 'ok, I want the shoes now', 'the music 🔥', 'the marketing team earned their check',
      'this is how you do an ad', 'play it during the games, please', 'the ending got me', 'cinema',
      "ran it back three times", "the voiceover alone", "better than most movies this year", "whoever wrote this deserves a raise", "the best one they've done",
      "I don't even need shoes and I'm buying them", "goosebumps", "the last shot is perfect", "the budget was on the screen", "instant classic",
      "put this in a museum"],
    localdeal: ['local legend status', "I'm going there this weekend", "the commercial is going to be so awkward and I can't wait", 'get that bag', 'small business, big star', 'been going there for years. good for them',
      "that's a fun one", 'support local', "he's everywhere now"],
    fanbuy: ['taking my money', 'I need a pair', 'the marketing works. I am sold', "he's everywhere now", 'superstar things', 'add to cart', 'my wallet is scared',
      'same. no shame', 'the brand found the right guy', 'he earned every dollar of it', 'I already told my whole family', "can't even be mad, that's my guy too",
      'this fanbase is something else 😂', 'down bad and proud', 'get in line', "we're all buying it, let's be honest", 'big business now', 'kids are going to want everything he wears',
      'a real one supports', 'the bag is secured', 'love to see him winning off the court too', 'buying two. one to wear, one to keep'],
    shoerumor: ['+rumor', 'sneaker free agency is wild', 'the brands are fighting over him', 'go where the money is', 'stay loyal', 'pick the best shoe, not the biggest check', 'the shoe game has more drama than the league'],
    // ---- gossip
    gossip: ['the tea is HOT ☕', "I shouldn't care about this but I do", 'not my business, but tell me more', 'here for the mess', 'let people live', "who's the source, the waiter?", 'I need more details',
      'this is why I have this app', 'leave them alone 😭 (keep posting)', '👀☕', 'the group chat needs to see this', 'I knew it', 'I did not have this on my card'],
    // ---- posts about you
    me_up: ["he's HIM", 'been saying this', 'the {Tn} got a gem', '{First} is the real deal', 'day ones knew', "he's only getting better", 'facts', 'put respect on his name', "he's good, let's not go crazy", "let's see it for a full season",
      'the hype is getting out of hand', 'earned it', 'this is accurate', 'tell em', '{First} is averaging {ppg}. the numbers back it up', 'finally someone said it', 'the league is in trouble', "can't wait to watch the next one",
      "he makes it look easy", "this is the guy", "that's a star", "the {Tn} are must-watch because of him", "every night he does this",
      "{First} doesn't get talked about enough", "the work is paying off", "different kind of player", "the scouting report on him is just \"good luck\"", "future of the league",
      "the tape backs it up", "{TC} has a real one"],
    me_down: ['the slander 😭', 'leave him alone', "he's not wrong though", 'one bad night', 'haters gonna hate', 'this take is lazy', "he'll be fine", 'you were wrong about him last time too', "somebody's been waiting to post this",
      'harsh but fair', 'watch the next game', 'respectfully, no', 'obsessed', 'bookmark this', '{First} is averaging {ppg}. relax', 'he has to be better. simple as that', 'the criticism comes with the spotlight'],
    me_talk: ['interesting', "we'll see", "he's going to be good", 'big year for {First}', 'all eyes on {First}', 'the pressure is real', 'he can handle it', 'let him play', "can't wait to watch", '👀', 'the {Tn} got a good one',
      'rooting for him', 'time will tell'],
    // ---- players' own posts
    p_win: ['great win', 'big W tonight', 'keep it rolling', "that's how you do it", 'good team win', 'on to the next', "y'all looked great tonight", 'needed that one', 'leader', 'tone setter', 'the work is paying off',
      'w|we love this team', 'w|{T} basketball 🔥', "w|that's our guy", "l|good game. we'll get you next time"],
    p_big: ['you were unreal tonight', "couldn't miss", 'take a bow', "best game I've seen you play", 'MVP stuff', 'the bag was open tonight', "they couldn't guard you", 'frame the box score', "and he's humble about it",
      'more of that, please', 'superstar', 'video game numbers', 'that rim looked like an ocean', 'special night', 'w|never leave us', "l|ok, you got us tonight. respect"],
    p_loss: ['keep your head up', 'not on you', "you'll get the next one", 'tough night, it happens', 'long season', 'appreciate the effort every night', 'bounce back game coming', 'we still believe', 'leaders own it. respect',
      'shake it off', 'the fight was there', 'w|we ride with you regardless', 'w|the team needs to help you out', 'l|good game. respect',
      "one game doesn't define a season", "the effort never dips", "you left it all out there", "nights like this make the good ones sweeter", "get some rest, go again",
      "still proud of this team", "nobody plays harder", "the shots will fall", "short memory. next one", "rough one, but we see the work",
      "w|we're with you through the bad ones too", "w|win or lose, that's our guy"],
    p_bad: ['everybody has those nights', 'shooters shoot', "next one's going in", 'respect for owning it', 'the gym will fix it', "one bad night doesn't change anything", 'flush it', "you'll go off next game, I can feel it",
      'accountability. love to see it', 'the rim owed you nothing tonight', 'short memory. next game'],
    p_mate: ['love the brotherhood', 'best teammate', 'that chemistry is real', 'this locker room is tight', 'love to see guys showing love', 'he really did go off', 'this team likes each other and it shows',
      'real recognize real', 'great duo', 'w|keep these two together forever'],
    p_streakW: ['keep it rolling', "don't stop now", 'this team is locked in', "nobody wants to see y'all right now", 'the vibes are immaculate', 'one game at a time', "w|we're never losing again", 'w|what a stretch'],
    p_streakL: ["y'all will figure it out", 'keep fighting', "it'll turn", 'stay together', "tough stretch. we're still here", 'the fans are with you', 'better days coming', 'something has to change though', 'w|we believe in this group'],
    p_life: ['love seeing this side of him', 'living his best life', 'more of this, please', 'he seems like a genuinely good dude', 'this is wholesome', 'off-court content is the best content', 'balance is important',
      'enjoy it, you earned it', 'ok, this is actually cool', 'relatable', "I'd watch a whole show of this", 'good for him', 'a man of many talents', 'big fan of this', 'invite me next time', 'this made my day'],
    p_work: ['the work shows', 'nobody outworks him', 'scary hours', "this is why he's great", "the league isn't ready", 'stay locked in', 'different breed', 'get some rest too!', 'year of the leap', 'hard work pays off',
      'love the mentality', 'gym rat', 'the grind never stops', 'this is what it takes'],
    p_gameday: ['go get it tonight', 'drop 30', "I'll be watching", 'lock in', 'big game, big players', 'good luck tonight', 'handle business', 'w|need a W tonight', "w|I'll be there in your jersey", 'l|not tonight 😈'],
    p_call: ['👀👀', "oh it's ON", "I'm not missing this game", 'said it with his chest', 'the reply is going to be good', 'bulletin board material', 'this league needs more of this', 'talk your talk', 'must-see TV tonight',
      "somebody's going to regret this"],
    p_brag: ['talk your talk', 'he can back it up', 'confidence is a skill', 'humble yourself (but also, fair)', 'the numbers agree', 'cocky. I like it', 'earned the right to say it', 'somebody had to say it, might as well be him'],
    p_cyear: ['pay the man', 'bag incoming 💰', 'contract year {AFirst} is scary', "he's about to get paid", 'the front office better be watching', 'bet on yourself', 'play well, get paid. simple'],
    p_rookie: ['welcome to the league', 'rookie wall who?', 'the future is bright', 'keep learning', 'year one and already a pro', 'you belong here', 'rookie of the year campaign starts now', 'the vets will show you the way'],
    p_vet: ['respect the longevity', 'still doing it at a high level', 'the OG', 'father time is losing this one', 'the young guys should be taking notes', "a pro's pro", 'one more year! (and then another)', 'seen it all'],
    p_bye: ['thank you for everything', 'going to miss you here', 'always welcome back', 'this one hurts', 'good luck in the next chapter', 'class act', 'the business side of this is brutal', 'forever a fan', 'you gave us everything',
      "wishing you nothing but the best", "you did everything right here", "the fans will never forget it", "go be great over there", "it's a business, but this one stings",
      "a pro from day one", "you'll get a standing ovation when you come back", "hate to see you go", "thank you for every night", "they got a good one",
      "new jersey, same support", "hurts, but good luck", "w|you'll always be one of ours", "w|still buying your jersey, wherever you go"],
    p_new: ['welcome!', "can't wait to see you in the new colors", 'great fit', 'new chapter, same hooper', 'the jersey is going to look good', 'big year coming', 'go be great', 'w|WELCOME HOME 🔥', 'w|already ordered the jersey'],
    p_stay: ['where you belong', 'loyalty 🙏', 'best news of the summer', 'home is home', 'run it back', 'legend status loading', 'w|never wanted you anywhere else', 'w|one of ours for life'],
    p_award: ['deserved 🏆', 'congrats!!', 'earned every bit of it', 'what a season', 'the work paid off', 'so happy for you', 'many more to come', 'put it on the shelf', 'no one deserves it more'],
    p_retire: ['thank you for everything 🫡', 'legend', 'what a career', 'the game will miss you', 'enjoy retirement', 'grew up watching you', 'one of the greats', "I'm not crying", 'forever a fan', 'jersey in the rafters when?',
      "thank you for all of it", "one of the real ones", "a career to be proud of", "the highlights live forever", "you made me love this game",
      "enjoy the next chapter, you earned it", "class from day one", "we were lucky to watch you", "the league got better because of you", "go enjoy the family",
      "you did it the right way", "nothing left to prove", "coaching next? we'd watch", "respect, always", "walked away on your own terms",
      "an honor to watch", "my favorite player, forever", "the game owes you one", "w|you'll always have a home here", "w|the best to ever wear our jersey"],
    p_hof: ['deserved 🏛️', 'congratulations, legend', 'first ballot', 'one of the greatest', 'the speech is going to make me cry', 'no one deserves it more', 'immortal',
      "the resume speaks for itself", "put the plaque up", "nobody argues this one", "a career worth celebrating", "what a journey",
      "honor well earned", "the jacket is going to look good on you", "legends only", "an easy vote", "you earned every bit of it",
      "we watched the whole ride", "the kids need to see the old tape", "from nowhere to forever", "one of the best I ever watched", "the Hall got better today",
      "salute, legend", "w|the best we ever had", "w|a proud day for the whole city"],
    p_rival: ['👀', 'the rivalry is real', "can't wait for the next one", 'respect between competitors', "he's not letting it go 😂", 'circle the calendar', 'talk your talk', 'this rivalry is the best thing in the league'],
    p_shoe: ['congrats on the deal!', 'need the shoes', 'big bag 💰', 'well deserved', 'the brand got a good one', 'when can I buy them?', 'first colorway better be clean', 'you earned that']
  };
  // who posted it. Lines here answer the person, whatever today's post says.
  var WHO = {
    duke: ['Duke 😂', 'the man loves his barbecue', 'focus, Duke', 'started with basketball and ended in the kitchen again', "I'm here for the food updates", 'invite me to the cookout', 'never change, Duke',
      'Hall of Fame player, Hall of Fame rambler', 'answer the man, people', 'my grandpa posts exactly like this', 'somebody help Duke with his question', 'this is the best account on the app',
      'I trust his food takes more than his basketball takes', 'Duke out here living his best life', 'what were we talking about again', 'protect Duke at all costs', 'low and slow, Duke. always',
      'I read this in his voice', 'the show is not the same without these', 'Duke, the people need a cookbook'],
    tripp: ['log off, Tripp', 'worst take on the app. again', 'he does this for attention and it works every time', 'the contrarian strikes again', 'never played, never needed to, never right', 'I hate that I read this twice',
      'Tripp, please', "you don't even believe this", 'this is performance art', 'ratio', 'somebody take his phone', "he's going to say the opposite tomorrow", 'wrong, but confidently', "blocked (I didn't block)",
      'hot take or cry for help?', 'I agree and I hate that I agree', 'name one game you watched', 'the lowercase makes it worse', 'Deacon is going to destroy this on the show', 'who lets him post'],
    steele: ['calm down, Jaxon', 'why are we yelling', "he'll flip by Friday", 'receipts (selective) 😂', 'screenshotted, as requested', 'engagement bait and I fell for it again', 'caps lock is not an argument',
      'he said the opposite last month', 'the Steele Cage is undefeated at overreacting', "ok, but he's kind of right", 'serious person here: no', 'all gas, no brakes, no memory', 'loud and wrong, or loud and right. never quiet'],
    tone: ['Unc 😂', 'Unc got jokes', 'Big Tone never misses', 'four rings, so he can say whatever he wants', 'Unc still got it', "I'm bein' real, this is funny", 'Tone is the best part of the show', "he's not wrong though",
      'Unc said what he said', 'this man is a national treasure', 'the delivery 😂', 'facts, Unc', 'I heard this in his voice', 'the rings talk', 'Unc woke up and chose jokes',
      "Unc don't play", "Tone been saying this", "four rings of wisdom", "say it again for the people in the back, Unc", "Tone cookin'",
      "can't argue with the big fella", "Unc is undefeated on this app", "somebody clip this", "Tone speaks, I listen", "big fella got a point",
      "Unc for commissioner"],
    deac: ["Deacon doesn't miss", 'the Final Word', 'respectfully disagree, Deacon', "this is why he's the best on that desk", 'no notes', 'he watches the games and it shows', 'smartest guy on the show',
      'said it better than I could', "too serious sometimes, but he's right", 'cold. accurate. Deacon.', "I disagree but I can't explain why", 'the only analyst I trust', "he's been wrong before, just saying",
      'you can tell he watched the tape',
      "the film never lies", "sharp as always", "the man does his homework", "can't argue with the tape", "I felt that one",
      "Deacon said it, so it's law", "calm, cold and correct", "noted and saved", "that's the take of the night", "the professor has spoken",
      "hard to argue with any of that"],
    dorsey: ['old school and I love it', 'grown-man basketball', 'this generation needs to hear this', 'ok unc, the game has changed', "he's right and the kids hate it", '14 seasons of experience talking', 'coach Dorsey when?',
      'respect to the vets', 'every young player should read this', 'here comes the back-in-my-day speech', "he's not wrong", 'real hoopers get it', 'hard truth', 'somebody put him on a bench with a clipboard'],
    eli: ["the numbers don't lie", "nerd stuff, but he's right", 'watch the games though', 'this is why I follow you', 'the spreadsheet has spoken', 'small sample size (I learned that here)', "explain it like I'm five",
      'analytics ruined basketball (great stat though)', 'eye test agrees', 'eye test disagrees', 'context matters, but good stat', 'saving this for my next argument', 'my group chat needs to see this',
      'true shooting guy strikes again', "I didn't know that. good stuff", 'now do my team', 'the chart emoji means business'],
    rae: ["this is the content I'm here for", 'great breakdown', 'I never would have noticed that', "now I can't unsee it", 'watch the weak side. always', 'coaches should be paying for this',
      'learned more here than in a full broadcast', 'more of these, please', 'this is why film matters', 'explains a lot', 'the weak side strikes again', "I'm going back to rewatch now", 'smartest account on this app',
      'the film never lies'],
    maven: ['trust the Maven', 'draft grades are astrology', 'saving this for year three', 'the tape does not lie', 'I need the full big board', 'prospects are people (but also grades) 😂', 'the Maven has spoken',
      'she has been right more than some front offices', 'bold. I respect it', 'draft season is the best season'],
    larry: ['not financial advice 😂', 'Larry, my wallet', 'fade or tail, that is the question', 'one lock a night, one heartbreak a night', 'the receipts keep this account honest', 'Lock City never sleeps', 'barely sports advice 😂'],
    tmt: ['Tony, put the trade machine down', 'does the money even work?', 'no GM is doing this', 'this would get you fired', 'I ran it and it works. scary', 'trade machine addiction is real', 'three-team version when?',
      'who says no? (everybody)', "actually not the worst one you've posted", 'the machine is not real life, Tony'],
    loyal: ['emergency episode when?', 'Mike is going through it', 'never change, Mike', 'downloading the pod now', "everything's a conspiracy with this guy 😂", 'most loyal fan in the league', "I listen every week, don't tell anyone",
      'the homer goggles are on tight', 'this is a man who loves his team', 'the podcast is going to be a long one this week'],
    lp: ['real sicko behavior. respect', 'somebody has to watch those games', 'the hero we need', 'go to sleep', 'I was watching too! there are two of us', 'true hoops fan', 'neutral. tired. iconic', 'this account is a public service',
      'the 11 PM game crew salutes you'],
    ryan: ['rank the replies next', 'your lists keep me up at night', 'fight me, he says. ok', 'bad list. great account', 'I disagree with every ranking and I read every one'],
    memes: [], bench: [], brick: [],
    dyn: ['the desk is going to be loud tomorrow', "can't wait for the show", '🚨🚨🚨', 'DYNAMITE is going to have a field day', 'I need Tone and Deacon on this immediately', 'setting the DVR'],
    tea: ['+gossip'], starwatch: ['+gossip'],
    swish: ['Be Seen ✨', 'Chip is going to be insufferable about this', 'the price tag is the personality', "if you have to ask how much... I'm asking how much", 'flashiest brand in the game', 'my feet are not ready and neither is my bank account'],
    vest: ['Wear the Work', 'most serious brand in the game', 'no gimmicks. just shoes', 'the performance guys', 'best shoe for actual hoopers', 'serious shoes for serious people'],
    boxis: ['say hi to Ray for me', 'since 1964 💙', 'my dad wore these', 'family owned and it shows', 'the heritage brand', 'classic. never goes out of style', 'Ray says hi back, probably'],
    'f:opt': ['Tasha has said this every year since 2009 😂', 'I admire the optimism', 'never change, Tasha', 'the belief is unmatched', "one day she'll be right", 'I need this level of confidence in my life',
      'delusional, in the best way', 'Tasha for team president'],
    'f:panic': ['somebody check on Pete', 'Pete, breathe', 'blood pressure check', 'he does this every game', 'drink some water, Pete', 'the most relatable account on this app', 'Pete is all of us', 'Pete, it is going to be okay (maybe)'],
    'f:gripe': ['Neil has never been happy a day in his life', 'never satisfied, as advertised', "he'd complain about a title", 'Neil, go outside', 'classic Neil', 'I kind of agree with Neil and it scares me', 'somebody get Neil a hobby'],
    'f:ruth': ['Ma Ruthie is the best fan in the league', 'we love you, Ma Ruthie 💛', 'protect her at all costs', 'save me a slice of pie', "everybody's grandma", 'season tickets since 1971. legend', 'this made my night',
      "she's too pure for this app", 'Ma Ruthie for owner'],
    'f:party': ['save me a seat on the bus 🚌', 'DJ Shuffle never misses a party', "what's the playlist tonight?", 'the bus has been busy this year', "where's the bus picking up?", 'turn it up 🎧', 'somebody check the mileage on that bus',
      'the bus never stops', 'I need the party bus schedule'],
    'f:rivA': ['the hater is strong with this one', 'does the hating pay well?', 'this rivalry lives on this account', 'never change, Lou', 'Big Lou has no chill'],
    'f:rivB': ['the hater is strong with this one', 'does the hating pay well?', 'this rivalry lives on this account', 'never change, Carmen', 'professional hater. unpaid. dedicated'],
    'f:stan': ['this account never sleeps', 'the dedication is real', 'most loyal account on the app', 'fan account of the year'],
    'f:mestan': ['this account never sleeps', 'day one, for real', 'the loyalty is unmatched', '{First} should follow this account back', 'notifications on, as instructed 🔔', 'fan account of the year'],
    'f:hater': ['Kev is obsessed', 'unbothered, but posting daily', 'Kev was not right', 'you think about him more than his own family does', 'receipts pinned, cope pinned', 'get a hobby, Kev', 'ok, that one was kind of fair',
      'the most bothered unbothered man alive'],
    // ---- by kind of account, when nothing else is known
    '@player': ['my guy', 'real one', 'we see you{act}', 'respect', '🙌', '💯', 'hooper{act}', 'one of my favorite players', 'keep going{act}', 'love when {AFirst} posts{act}', 'always rooting for you', '🔥🔥{up}', 'my kid has your jersey',
      'saw you play in person last month. even better live{act}', 'stays out of the drama and just hoops. respect', 'one of the hardest workers in the league{act}', '{AFirst} is averaging {appg} and still underrated{act}',
      'the most important player on the {ATn}{act}', 'been a fan since your rookie year', 'underrated and it is not close{act}', 'big fan', 'follow back? 🥺{act}{up}', 'the {ATn} are lucky to have you{act}', "can't wait for the next game{act}",
      '{AName} is the reason I watch the {ATn}{act}', 'seems like a genuine guy', 'appreciate you, {AFirst}', 'a pro', '👏👏{up}', 'the people love you', 'keep being you{act}', 'future All-Star{act}{up}', 'this league is better with {AFirst} in it',
      'sign my jersey one day 🙏{up}', 'always shows love to the fans', 'a role model for the kids', 'never change', 'the fans appreciate you more than you know', 'one of the good ones', 'grateful we get to watch you'],
    '@team': ['w|love this team', 'w|{T} for life', "w|let's go {T}{act}", 'w|{TC} stand up', 'w|every night, win or lose', 'w|been to every home game this year{act}', 'w|season ticket holder, checking in', 'admin 🤝',
      'whoever runs this account deserves a raise', '👏{up}', 'the {T} play hard every night{act}', 'w|watching every game this year{act}', 'w|this group is fun to watch{act}'],
    '@fan': ['lol', 'real', 'same', 'this', 'you get it', 'one of us', 'respect', 'big mood', 'I feel that', 'okay, relax 😂', 'fan of the year', 'never change'],
    '@analyst': ['+take'],
    '@insider': ['+report'],
    '@rumor': ['+rumor'],
    '@meme': ['+meme'],
    '@media': ['+news'],
    '@official': ['+news'],
    '@celeb': ['big fan', 'come to my city', 'legend', 'follow back?', 'we love you', '🔥🔥', 'icon', 'notice me 🥺', 'you never miss', 'first', 'living rent free in my feed'],
    '@her': ['we love you', 'icon', 'obsessed', 'she never misses', '😍', 'my favorite', 'living for this', 'the caption 😭', 'notice me 🥺', 'iconic behavior', 'say more', 'mother'],
    '@herme': ['{First} is a lucky man', 'couple goals', 'the timeline is jealous', 'ok, we see you two', 'power couple', '{First} is punching above his weight 😂', 'happy for them'],
    '@brand': ['need a pair', 'take my money', 'restock when?', 'the prices though 😭', 'been wearing these since high school', 'drop the next colorway already', 'best in the game']
  };
  // old saves and other modules: the first matching rule names the topic of a post nobody tagged
  var RX_TAGS = [['#Retirement', 'retire'], ['#HallOfFame', 'hof'], ['#LastRide', 'lastride'], ['#Finals', 'champs'], ['#MVP', 'award'], ['#Awards', 'award'], ['#AllStar', 'allstars'], ['#Transactions', 'moves'],
    ['#TradeRequest', 'tradereq'], ['#TradeDeadline', 'deadline'], ['#FreeAgency', 'fa'], ['#OpeningNight', 'seasonopen'], ['#Draft', 'draftday'], ['#Playoffs', 'bracket'], ['#ConeWatch', 'show'], ['#Predictions', 'titlepick'], ['#StatLeaders', 'leaders'], ['#SteeleTop5', 'ranking'],
    ['#Top10', 'overrated'], ['#LockOfTheNight', 'lock']];
  var GOSSIP_ACCT = { tea: 1, starwatch: 1 }, BRAND_ACCT = { swish: 1, vest: 1, boxis: 1 };
  var RX_KEEP = { '@player': 1, '@team': 1, '@her': 1, '@herme': 1, '@brand': 1, '@celeb': 1 };   // kinds of account the crowd talks to directly
  var RX_HOT = { teamwin: 1, fanwin: 1, bignight: 1, champs: 1, clinch: 1, p_big: 1, p_win: 1, gameday: 1, p_gameday: 1, praise: 1, me_up: 1, award: 1, t_welcome: 1, p_streakW: 1, streakW: 1, sigshoe: 1, shoedrop: 1, song_hi: 1, song_big: 1 };   // where a 🔥 fits
  var RX_UP = { praise: 1, me_up: 1, bignight: 1, award: 1, p_big: 1 };   // posts about you where the crowd may talk about your season
  // {act} lines assume the subject still plays; {up} lines are cheerful and stay out of a thread where somebody is hurting
  var RX_DONE = { retire: 1, hof: 1, p_retire: 1, p_hof: 1 };
  var RX_DOWN = { retire: 1, p_retire: 1, lastride: 1, p_loss: 1, p_bad: 1, p_streakL: 1, p_bye: 1, t_thanks: 1, teamloss: 1, fanloss: 1, seasonover: 1, gripe: 1, waive: 1, gmfire: 1, tradereq: 1, lockmiss: 1, pickmiss: 1, me_down: 1, roast: 1, song_lo: 1 };
  var rxParsed = {}, rxWatch = null;
  function rxPool(key, own) {   // -> [{ t, s }] with '+other' pools folded in
    var id = (own ? 'W:' : 'R:') + key; if (rxParsed[id]) return rxParsed[id];
    var src = (own ? WHO : RX)[key] || [], out = [];
    src.forEach(function (x) {
      if (x.charAt(0) === '+') { rxPool(x.slice(1), false).forEach(function (y) { out.push(y); }); return; }
      var s = x.charAt(1) === '|' && (x.charAt(0) === 'w' || x.charAt(0) === 'l') ? x.charAt(0) : 'n';
      out.push({ t: s === 'n' ? x : x.slice(2), s: s });
    });
    return (rxParsed[id] = out);
  }
  function rxGuess(p, ac, aboutMe) {
    var g = p.g || [], tier = ac ? ac.tier : '', i;
    if (GOSSIP_ACCT[p.a]) return 'gossip';
    if (p.c === 'meme') return 'meme';
    if (p.video) return 'film';
    if (p._rxd && RX[p._rxd]) { if (tier !== 'fan') return p._rxd; if (!(p.x && p.x.me === -1)) return 'fanbuy'; }   // a fan under a deal talks about buying, not sources
    if (p.c === 'rum') return tier === 'insider' ? 'report' : 'rumor';
    if (p.tr) return 'trade';
    if (p.aw) return 'award';
    if (p.dr) return 'draftpick';
    if (p.ct) return p.ct.k === 'shoe' ? 'shoedeal' : p.ct.k === 'sig' ? 'sigshoe' : p.ct.k === 'local' ? 'localdeal' : 'signing';
    if (p.sc) return 'final';
    if (tier !== 'player') for (i = 0; i < RX_TAGS.length; i++) if (g.indexOf(RX_TAGS[i][0]) >= 0) {
      // a post saved before topics existed: Larry's settled locks carry the same hashtag as his picks
      if (RX_TAGS[i][1] === 'lock' && /✅/.test(p.t)) return 'lockhit';
      if (RX_TAGS[i][1] === 'lock' && /❌|Lock lost|Lost the lock/.test(p.t)) return 'lockmiss';
      return RX_TAGS[i][1];
    }
    if (aboutMe && p.c === 'ana' && tier !== 'player') return p.x && p.x.me === 1 ? 'me_up' : p.x && p.x.me === -1 ? 'me_down' : 'me_talk';
    return null;
  }
  function rxWhoKey(p, ac, aboutMe) {
    var a = String(p.a);
    if (WHO[a]) return a;
    if (a.indexOf('c:') === 0) return aboutMe ? '@herme' : '@her';
    if (BRAND_ACCT[a]) return '@brand';
    return ac && WHO['@' + ac.tier] ? '@' + ac.tier : null;
  }
  // everything the crowd may know about one post: its topic, who wrote it, and the facts in it
  function rxPlan(C, p, ac) {
    var st = C.st, S = SimM(), P = st.player, r = p._rx, f = {}, k = null, m = {}, ab = p.ab || [], aboutMe = ab.indexOf('me') >= 0, teams = st.league.teams;
    if (typeof r === 'string') k = r; else if (r && typeof r === 'object') { f = r; k = r.k; }
    if (k === '-') k = null;   // '-': nothing to add, answer the person
    else if (!k || !RX[k]) k = rxGuess(p, ac, aboutMe);
    var tid = f.w != null ? f.w : null, oid = f.l != null ? f.l : null, pid = f.p != null ? f.p : null, C0 = { S: S, st: st };
    if (p.sc && tid == null) { var aw = p.sc.sa > p.sc.sb; tid = aw ? p.sc.a : p.sc.b; oid = aw ? p.sc.b : p.sc.a; m.ws = Math.max(p.sc.sa, p.sc.sb); m.ls = Math.min(p.sc.sa, p.sc.sb); m.m = m.ws - m.ls; }
    ab.forEach(function (a) { a = String(a); if (a.indexOf('t:') === 0 && tid == null) tid = a.slice(2); if (a.indexOf('p:') === 0 && pid == null) pid = a.slice(2); });
    if (pid == null && aboutMe) pid = 'me';
    if (pid == null && ac && ac.pid) pid = ac.pid;
    if (tid == null && ac && ac.tid != null && (ac.tier === 'team' || ac.tier === 'fan' || ac.tier === 'player' || p.a === 'loyal')) tid = ac.tid;
    var pl = pid === 'me' ? P : pid != null ? findAnyP(st, pid) : null, pt = pid === 'me' ? S.myTeam(st) : pl ? teamOf(st, pl.id) : null;
    if (tid == null && pt) tid = pt.id;
    var T = tid != null ? S.team(st, tid) : null, O = oid != null ? S.team(st, oid) : null;
    if (T) { m.T = T.name; m.TC = T.city; var tr = recStr(C0, T.id); if (tr !== '0-0') m.TR = tr; }
    if (O) m.O = O.name;
    if (m.ws != null || f.ws != null) { if (f.ws != null) { m.ws = f.ws; m.ls = f.ls; m.m = f.ws - f.ls; } if (T && O) { m.W = T.name; m.L = O.name; } if (m.m <= 5) m.cl = ''; if (m.m >= 20) m.bl = ''; }
    if (pl) {
      m.P = pl.name; m.S = pl.last || sur(pl.name); m.F = first(pl.name);
      var av = S.seasonAvg(st, pid === 'me' ? { isMe: true } : pl); if (av && av.pts != null && av.g >= 3) m.ppg = f1(av.pts);
    }
    if (f.pts != null) m.pts = f.pts;
    if (f.n != null) m.n = f.n;
    (f.g || []).forEach(function (x) { if (x) m[x] = ''; });
    if (!RX_DONE[k]) m.act = '';
    if (!RX_DOWN[k]) m.up = '';
    // the account itself, and you
    if (ac && ac.pid) { var ap = findAnyP(st, ac.pid); if (ap) { m.AName = ap.name; m.AFirst = first(ap.name); var pa = S.seasonAvg(st, ap); if (pa && pa.pts != null && pa.g >= 3) m.appg = f1(pa.pts); } }
    if (ac && ac.tid != null) { var AT = S.team(st, ac.tid); if (AT) m.ATn = AT.name; }
    var MT = S.myTeam(st); m.First = first(P.name); if (MT) m.Tn = MT.name;
    // the topic first; then the person, when the crowd knows them by name (a host, a recurring fan, a player, a team);
    // lines for that kind of account are only a spare, for a thread the first two cannot fill
    var who = rxWhoKey(p, ac, aboutMe), pools = [], named = who && (who.charAt(0) !== '@' || RX_KEEP[who]);
    if (k) pools.push([rxPool(k, false), 3]);
    if (who && (named || !k) && rxPool(who, true).length) pools.push([rxPool(who, true), k ? 1.2 : 3]);
    var base = ac && WHO['@' + ac.tier] ? '@' + ac.tier : null, spare = base && base !== who ? rxPool(base, true) : who && !named && k ? rxPool(who, true) : null;
    if (!pools.length) { pools.push([spare || rxPool('take', false), 1]); spare = null; }
    return { k: k, who: who, m: m, pools: pools, spare: spare, w: T ? teams.indexOf(T) : -1, l: O ? teams.indexOf(O) : -1, mine: aboutMe && !!RX_UP[k] };
  }
  var RX_EMO = ['🔥', '💯', '👏', '‼️'], RX_CALM = ['🙏', '‼️'], RX_SOFT = ['🙏', '🫡'], RX_LOL = ['😭', '😂', '💀'];
  // fill a post by somebody else with crowd replies until it has `want`
  function rxFill(C, p, want, ac) {
    var st = C.st, R = C.R, plan = rxPlan(C, p, ac), nT = st.league.teams.length;
    p.rep = p.rep || [];
    var from = p.rep.length, sides = rxWatch ? [] : null;
    var have = {}; p.rep.forEach(function (r) { have[r.t] = 1; });
    var deck = function (lines, wt) {
      var q = [];
      lines.forEach(function (c) {
        if ((c.s === 'w' && plan.w < 0) || (c.s === 'l' && plan.l < 0)) return;
        var t = fill(c.t, plan.m); if (/\{\w+\}/.test(t) || !t || have[t]) return;
        q.push({ t: t, s: c.s });
      });
      return { w: wt, q: R.shuffle(q) };
    };
    var decks = plan.pools.map(function (x) { return deck(x[0], x[1]); }).filter(function (d) { return d.q.length; }), room = 0;
    decks.forEach(function (d) { room += d.q.length; });
    if (plan.spare && room < (want - p.rep.length) * 1.15) { var sd = deck(plan.spare, 0.5); sd.q.forEach(function (c) { c.sp = 1; }); if (sd.q.length) decks.push(sd); }
    if (plan.mine) { var mf = crowdFacts(st, p, ac), mq = []; REAL.mine.forEach(function (t0) { var t = fill(t0, mf); if (!/\{\w+\}/.test(t) && !/\byour?\b/i.test(t) && !have[t]) mq.push({ t: t, s: 'n' }); }); if (mq.length) decks.push({ w: 0.5, q: R.shuffle(mq).slice(0, 3) }); }
    var used = {}, n = 0, tries = 0, salt = hash(String(p.at) + ':' + p.t), laugh = plan.k === 'meme' || plan.k === 'memeroast';
    while (p.rep.length < want && decks.length && tries++ < want * 8) {
      var tot = 0, i; for (i = 0; i < decks.length; i++) tot += decks[i].w;
      var x = R.f() * tot, d = decks[decks.length - 1]; for (i = 0; i < decks.length; i++) { x -= decks[i].w; if (x < 0) { d = decks[i]; break; } }
      var c = d.q.pop(); if (!d.q.length) decks.splice(decks.indexOf(d), 1);
      if (have[c.t]) continue;
      var ti = c.s === 'w' ? plan.w : c.s === 'l' ? plan.l : -1;
      var id = ti >= 0 ? ti + nT * R.int(0, Math.floor((4999 - ti) / nT)) : (salt + n * 7919 + R.int(0, 9999)) % 5000;
      if (used[id]) { id = ti >= 0 ? ti + nT * R.int(0, Math.floor((4999 - ti) / nT)) : (id + 1 + R.int(0, 4000)) % 5000; if (used[id]) continue; }
      used[id] = 1; have[c.t] = 1; n++;
      var t = c.t;
      if (t.length < 26 && /^[A-Za-z' ]+$/.test(t) && R.chance(0.12)) { var t2 = t + ' ' + R.pick(laugh ? RX_LOL : RX_DOWN[plan.k] ? RX_SOFT : RX_HOT[plan.k] && c.s !== 'l' ? RX_EMO : RX_CALM); if (!have[t2]) { t = t2; have[t2] = 1; } }
      p.rep.push({ a: 'x:' + id, t: t, at: (p.at || 0) + R.int(1, 300) });
      if (sides) sides.push({ a: 'x:' + id, t: t, s: c.s, sp: c.sp || 0 });
    }
    if (rxWatch) { try { rxWatch(p, plan, sides, from); } catch (e) { } }
    p.rep.sort(function (a, b) { return a.at - b.at; });
  }

  // v84.1 (Shine: an old post still had the old replies): the first time a save opens on this version, the crowd under
  // posts already in the feed is written again by the same rules. Named replies (hosts, teammates, you) stay, the count
  // stays, and a post that carries no topic is answered through its poster's persona.
  var RX_V = 84;
  function rxRefresh(st) {
    var w = mem(st); if (w.rxv === RX_V) return 0;
    w.rxv = RX_V;
    if (!w.posts.length) return 0;
    var C = Batch(st, 'rx:' + RX_V, w.now, w.now + 1), n = 0;
    w.posts.forEach(function (p) {
      if (p.a === 'me' || !p.rep || !p.rep.length) return;
      var old = p.rep, keep = old.filter(function (r) { return String(r.a).indexOf('x:') !== 0; });
      if (keep.length === old.length) return;
      try {
        var ac = acct(st, p.a, p.hint); if (!ac) return;
        p.rep = keep.slice();
        rxFill(C, p, old.length, ac);
        p.rep.forEach(function (r) { if (r.l == null) r.l = Math.max(0, Math.round(engage(C, acct(st, r.a), 0.5).l * 0.35)); });
        n++;
      } catch (e) { p.rep = old; }
    });
    return n;
  }

  // ------------------------------------------------------------------ the voices: lines shared by several generators
  // Duke talks ball for half a sentence and then the ribs come up.
  var DUKE_OFF = [
    'anybody know how to get ribs to fall off the bone without dryin\' \'em out?',
    'somebody put me on a good barbecue place in {city}.',
    'my smoker been actin\' up again and I\'m takin\' it personal.',
    'who still sells boiled peanuts in {city}? Askin\' for me.',
    'anybody know if the barbecue place on 5th is open on Sundays?',
    'my truck made a noise today I ain\'t never heard before. Sounded like a goose.',
    'got a new rub for my brisket. Coffee and brown sugar. Don\'t tell nobody.',
    'church potluck Sunday. Somebody brought store-bought potato salad. We prayin\' for \'em.',
    'my dog Biscuit ate a whole rotisserie chicken off the counter. He fine. I ain\'t.',
    'is it wrong to put pimento cheese on a burger? Askin\' for a Hall of Famer.',
    'my cousin Earl says he can out-fish me. Earl can\'t out-fish a bathtub.',
    'been tryin\' to smoke a turkey for nine hours. The turkey winnin\'.',
    'peach cobbler or banana puddin\'? Wrong answers only. (It\'s banana puddin\'.)',
    'what\'s the best gas station biscuit in {city}? Be honest with me.',
    'Tone ate my sandwich in the green room again. I got witnesses.',
    'fixin\' to go to the fair Saturday. They got fried butter on a stick. I\'m a grown man and I\'m gon\' eat it.',
    'my wife says I got too many grills. I got four. That ain\'t too many, that\'s a rotation.',
    'how long y\'all rest a brisket? And don\'t say "until it\'s done," Tripp.',
    'found a diner in {city} that does chicken-fried steak the size of a hubcap. Lord have mercy.',
    'my neighbor been mowin\' his lawn at 6 AM. I\'m fixin\' to have a word.',
    'y\'all ever had a tomato sandwich in July? That\'s what heaven taste like.',
    'I bought a new recliner. Ain\'t got up since Tuesday.',
    'reckon I\'ll try smokin\' a meatloaf. Pray for me.',
    'anybody got a good sweet tea recipe that ain\'t just sugar? Mine just sugar.',
    'my grandbaby asked me how many rings I got. I changed the subject to pancakes.'
  ];
  var DUKE_JOIN = ['. Anyway, ', '. Also ', '. Unrelated, but ', '. Changin\' the subject, ', '… anyhow, ', '. Speakin\' of nothin\', '];
  function dukeSay(C, react, map) {
    var a = line(C, 'duke', react, map), b = line(C, 'duke:off', DUKE_OFF, map);
    return a.replace(/[.!]$/, '') + C.R.pick(DUKE_JOIN) + b;
  }
  // a reply a fan throws at a bad take
  var FAN_SNAP = ['You\'re genuinely an idiot.', 'Delete this.', 'Bro watched the game on mute.', 'This is the worst take I\'ve read today and I read a lot of them.',
    'Log off.', 'Ratio.', 'Who let him have a phone?', 'Not even close. Not even in the same building as close.', 'Sir this is a basketball app.', 'Name one (1) game you watched.'];
  var LAUGH = ['💀💀💀', 'LMAOOO', 'not this 😭😭', 'I\'m crying 😂', 'the accuracy 💀', 'this app is undefeated', 'why is this so real', 'bro 😭', 'stoppp 😂', 'they gotta be stopped'];
  var DEAC_FIX = ['You\'re both missing the point. {point}', 'Neither of you is right. {point}', 'Everybody calm down. {point}', 'This is not complicated. {point}'];
  var TONE_ROAST = ['Kids\' menu take. 🍟', 'Yeah nah. Not even a little bit, bro.', 'Tripp. Nephew. Put the phone down.', 'I\'m bein\' real, that\'s the craziest thing I read all week.',
    'Somebody take Tripp\'s Wi-Fi password away 😂', 'Put some gravy on that take, it\'s dry.'];
  var ELI_SS = ['Small sample size.', 'Per 100 possessions this is still wrong.', 'Respectfully, the numbers disagree. 📊', 'I ran it through the model. The model laughed.'];

  // team stat ranks (sums of this season's player lines): for the film room and Tripp's rare good point
  function teamRanks(C) {
    if (C._tr) return C._tr;
    var rows = C.st.league.teams.map(function (t) {
      var s = [0, 0, 0, 0, 0, 0], g = Math.max(1, t.w + t.l), S = C.S;
      t.roster.forEach(function (p) { var x = p.sx && p.sx.s === C.st.season ? p.sx.r : null; if (!x) return; s[0] += x[3] || 0; s[1] += x[5] || 0; s[2] += x[6] || 0; s[3] += x[12] || 0; s[4] += x[7] || 0; s[5] += x[8] || 0; });
      if (t.id === C.st.player.teamId && C.st.seasonLine) { var L = C.st.seasonLine; s[0] += L.pts || 0; s[1] += L.reb || 0; s[2] += L.ast || 0; s[3] += L.tpm || 0; s[4] += L.stl || 0; s[5] += L.blk || 0; }
      void S;
      return { id: t.id, pts: s[0] / g, reb: s[1] / g, ast: s[2] / g, tpm: s[3] / g, stl: s[4] / g, blk: s[5] / g };
    });
    var out = {};
    ['pts', 'reb', 'ast', 'tpm', 'stl', 'blk'].forEach(function (k) {
      rows.slice().sort(function (a, b) { return b[k] - a[k]; }).forEach(function (r, i) { (out[r.id] = out[r.id] || { v: {} })[k] = i + 1; out[r.id].v[k] = r[k]; });
    });
    return (C._tr = out);
  }
  function identity(C, tid) { try { return C.S.teamIdentity(C.st, tid); } catch (e) { return null; } }

  // ------------------------------------------------------------------ a game night (sim.js -> Tweeter.afterGame)
  // night: { key, week, po, round, label, games: [{ a, b, home, sa, sb, po, top, tm }], my: { a, b, home, sa, sb, sat, grade, mvp, line, top, tm, gw } }
  function onNight(st, night) {
    var w = mem(st), key = 'n:' + night.key;
    if (!night || !night.my || w.done[key]) return 0;
    w.done[key] = 1;
    w.arc.gn = (w.arc.gn || 0) + 1;   // v32: games counted, for how often players post (03b-players.js)
    var season = +String(night.key).split(':')[0] || st.season;
    var gt = gameTime(season, night.week, st), C = Batch(st, key, gt + 150, gt + 330);
    C.night = night; C.season = season;
    if (w.tlS !== season) { w.tl = {}; w.tlS = season; }
    // every game of the night, with the lines of the players who played in it
    var G = [], my = night.my;
    var add = function (g, mine) {
      var A = teamT(C, g.a), B = teamT(C, g.b); if (!A || !B) return;
      var win = g.sa > g.sb, x = { a: A, b: B, sa: g.sa, sb: g.sb, home: g.home, W: win ? A : B, L: win ? B : A, ws: Math.max(g.sa, g.sb), ls: Math.min(g.sa, g.sb), m: Math.abs(g.sa - g.sb), mine: !!mine, top: g.top || [], tm: g.tm || [], lines: [] };
      try { var p = C.S.simOdds(st, g.a, g.b, !!g.home, !!night.po); x.pW = win ? p : 1 - p; } catch (e) { x.pW = 0.5; }
      [[A, B, g.sa, g.sb], [B, A, g.sb, g.sa]].forEach(function (s) {
        s[0].roster.forEach(function (p) { var L = glLine(C, p, s[1].id, s[2], s[3]); if (L) x.lines.push({ p: p, t: s[0], o: s[1], L: L, won: s[2] > s[3] }); });
      });
      if (mine && my.line && !my.sat) x.lines.push({ p: { id: 'me', isMe: true, name: st.player.name, last: sur(st.player.name), pos: st.player.position, nickname: st.player.nickname }, t: A, o: B, L: my.line, won: g.sa > g.sb, me: 1 });
      if (!night.po) { [A, B].forEach(function (t) { var s0 = (w.tl[t.id] || '') + ((t === x.W) ? 'W' : 'L'); w.tl[t.id] = s0.slice(-12); }); }
      G.push(x);
    };
    add(my, true);
    (night.games || []).forEach(function (g) { add(g, false); });
    if (!G.length) return 0;
    C.G = G; C.mine = G[0];
    var all = []; G.forEach(function (g) { g.lines.forEach(function (l) { l.g = g; all.push(l); }); });
    all.sort(function (a, b) { return b.L.pts - a.L.pts; });
    C.lines = all;
    try { myGamePosts(C); } catch (e) { warn(e); }
    try { teamNight(C); } catch (e) { warn(e); }   // v32: every team's account, not just yours
    try { roundupPosts(C); } catch (e) { warn(e); }
    try { starPosts(C); } catch (e) { warn(e); }
    try { playerNight(C); } catch (e) { warn(e); }   // v32: players around the league, on their own nights
    try { analystNight(C); } catch (e) { warn(e); }
    try { fanNight(C); } catch (e) { warn(e); }
    try { memeNight(C); } catch (e) { warn(e); }
    try { dynNight(C); } catch (e) { warn(e); }
    try { dynClips(C, 'epPre'); } catch (e) { warn(e); }   // v32: fans clip the funny bits of tonight's pregame
    try { larrySettle(C); } catch (e) { warn(e); }
    try { rivalryNight(C); } catch (e) { warn(e); }
    try { seasonTurns(C); } catch (e) { warn(e); }
    try { rumorsSettleNight(C); } catch (e) { warn(e); }
    try { logPosts(C, 'season'); } catch (e) { warn(e); }
    try { newsPosts(C); } catch (e) { warn(e); }
    try { careerDiff(C); } catch (e) { warn(e); }
    try { threads(C); } catch (e) { warn(e); }
    return commit(C).length;
  }
  function warn(e) { if (typeof console !== 'undefined') console.warn('tweeter', e); }

  // ---- your game: the final, your team's account, the wire
  function myGamePosts(C) {
    var g = C.mine, st = C.st, my = C.night.my, P = st.player, us = g.a, them = g.b, win = g.sa > g.sb, po = C.night.po;
    var lab = po ? (C.night.label || 'Playoffs').toUpperCase() + ' · ' : '', ot = my.ot ? ' (OT)' : '';
    var best = function (t) { var b = null; g.lines.forEach(function (l) { if (l.t === t && (!b || l.L.pts > b.L.pts)) b = l; }); return b; };
    var bU = best(us), bT = best(them), meL = my.sat ? null : my.line;
    var tops = [bU, bT].filter(Boolean).map(function (l) { return (l.me ? P.name : l.p.name) + ' ' + l.L.pts; }).join(', ');
    post(C, 'wire', 'news', lab + line(C, 'wire', ['FINAL{ot}: {W} {ws}, {L} {ls}. {tops}.', 'Final{ot} in {city}: {W} {ws}, {L} {ls}. Leading scorers: {tops}.', '{W} {ws}, {L} {ls}. Final{ot}. {tops}.'],
      { W: g.W.name, L: g.L.name, ws: g.ws, ls: g.ls, ot: ot, tops: tops, city: (g.home ? us : them).city }) + (po && C.night.ser && C.night.ser.status ? ' ' + C.night.ser.status + '.' : ''), { dt: 2, k: 'final', rx: 'final', sc: sc(g, po), ab: ['t:' + us.id, 't:' + them.id].concat(meL ? ['me'] : []), g: ['t:' + us.id] });
    // your team's account
    var tag = teamTag(us), M = { ws: g.ws, ls: g.ls, opp: them.name, me: P.name, P: sur(P.name), pts: meL ? meL.pts : 0, top: bU ? (bU.me ? P.name : bU.p.name) : us.name, tp: bU ? bU.L.pts : 0, tag: tag, rec: recStr(C, us.id) };
    var wBase = ['FINAL. {Name} WIN {ws}-{ls}! {tag}', 'Ball game. {ws}-{ls} over the {opp}. {tag} 💪', 'W. 🧹 {top} with {tp}. {tag}', 'That\'s a dub! {ws}-{ls}. {rec} on the season. {tag}'], wPool = wBase;
    if (meL && meL.pts >= 25) wPool = ['{me} said not tonight. {pts} PTS and a {ws}-{ls} win. {tag}', '{P} TOOK OVER. {pts} in the win. 🔥 {tag}', 'Give it up for {me}: {pts} points. {Name} win {ws}-{ls}. {tag}'];
    var lPool = ['Final from {city}. We go again next game.', 'Not our night. Final: {ls}-{ws}. {top} led the way with {tp}.', 'Final: {ls}-{ws}. On to the next one. {tag}', 'Tough one. {top} with {tp}. We\'ll be back.'];
    M.Name = us.name.toUpperCase(); M.city = (g.home ? us : them).city;
    post(C, 't:' + us.id, 'news', line(C, 't:' + us.id, win ? wPool : lPool, M), { dt: 6, k: 'team', ab: ['t:' + us.id].concat(meL ? ['me'] : []), mag: win ? 1.3 : 0.7, rx: { k: win ? 'teamwin' : 'teamloss', w: us.id, l: them.id, p: bU ? (bU.me ? 'me' : bU.p.id) : null } });
    // the opponent's account: teamNight (03e-teams.js) posts every team's final now
    C.my = { g: g, win: win, L: meL, grade: my.grade, mvp: my.mvp, gw: my.gw || 0, sat: my.sat, bU: bU, bT: bT };
  }
  function sc(g, po) { return { a: g.a.id, b: g.b.id, sa: g.sa, sb: g.sb, h: g.home ? 1 : 0, po: po ? 1 : 0 }; }
  function teamTag(t) { var k = hash(t.id + ':tag') % 4, N = clean(t.name), c = clean(t.city.split(' ')[0]); return ['#' + N + 'Nation', '#WeAre' + N, '#' + c + 'Hoops', '#' + N + 'Up'][k]; }

  // ---- around the league: one roundup, plus the night's best line
  function roundupPosts(C) {
    var others = C.G.filter(function (g) { return !g.mine; });
    if (!others.length) return;
    var interest = function (g) { var t = g.top.reduce(function (s, x) { return s + (x ? x[2] : 0); }, 0); return t + (g.m <= 4 ? 18 : 0) + (g.pW < 0.3 ? 22 : 0) + (g.m >= 25 ? 10 : 0) + (rankMap(C)[g.W.id] || {}).pct * 20; };
    var list = others.slice().sort(function (a, b) { return interest(b) - interest(a); }).slice(0, C.night.po ? 3 : 4);
    var rows = list.map(function (g) {
      var t = g.top[g.W === g.a ? 0 : 1];
      return g.W.abbr + ' ' + g.ws + ', ' + g.L.abbr + ' ' + g.ls + (t ? ' (' + sur(t[1]) + ' ' + t[2] + ')' : '');
    });
    post(C, 'wire', 'news', (C.night.po ? 'Elsewhere in the playoffs:\n' : line(C, 'wire', ['Around the league tonight:', 'Tonight\'s other finals:', 'The rest of the slate:', 'Final scores from around the league:']) + '\n') + rows.join('\n'),
      { dt: 40, k: 'final', rx: 'slate', ab: list.map(function (g) { return 't:' + g.W.id; }) });
  }
  function starPosts(C) {
    var top = C.lines[0]; if (!top) return;
    var w = C.w, s = C.season, L = top.L, isMe = !!top.me, nm = isMe ? C.st.player.name : top.p.name, pid = isMe ? 'me' : top.p.id;
    var hi = w.arc.hi && w.arc.hi.s === s ? w.arc.hi : null, record = !hi || L.pts > hi.pts;
    if (L.pts >= 30 || (L.pts >= 10 && L.reb >= 10 && L.ast >= 10)) {
      var td = L.pts >= 10 && L.reb >= 10 && L.ast >= 10, M = { n: nm, pts: L.pts, reb: L.reb, ast: L.ast, fg: fgTxt(L), T: top.t.name, O: top.o.name };
      post(C, 'htv', 'news', line(C, 'htv', td ? ['Triple-double for {n}: {pts} PTS, {reb} REB, {ast} AST in the {T}\' {res} over the {O}.', '{n} filled up the box tonight: {pts}/{reb}/{ast}. 📈']
        : top.won ? ['{n} tonight: {pts} PTS on {fg} shooting in the {T} win over the {O}. 🔥', '{pts} for {n}. The {T} beat the {O} and it wasn\'t close to anyone else\'s night.', 'Bucket after bucket. {n} goes for {pts} as the {T} get past the {O}.']
          : ['{n} put up {pts} on {fg} shooting, but the {O} got the win.', '{pts} from {n} in a losing effort against the {O}.'], Object.assign(M, { res: top.won ? 'win' : 'loss' })),
        { dt: 25, k: 'final', rx: { k: 'bignight', p: pid, w: top.t.id, l: top.o.id, pts: L.pts, g: [top.won ? 'won' : 'lost', td ? 'td' : null] }, ln: ln(pid, nm, top.t.id, L), ab: [isMe ? 'me' : 'p:' + pid, 't:' + top.t.id], g: [isMe ? 'me' : 'p:' + pid], mag: 1.4 });
    }
    if (L.pts >= 30 && record && (hi || C.night.week >= 3)) {
      w.arc.hi = { s: s, pts: L.pts, n: nm };
      post(C, 'league', 'news', fill('{n} scored {pts} points tonight, the most by any player in a game this season.', { n: nm, pts: L.pts }), { dt: 60, k: 'official', rx: { k: 'bignight', p: pid, w: top.t.id, l: top.o.id, pts: L.pts, g: [top.won ? 'won' : 'lost'] }, img: pic(C, 'court', pid, { pose: C.R.pick(['dunk', 'shoot', 'celebrate']) }), ab: [isMe ? 'me' : 'p:' + pid], g: [isMe ? 'me' : 'p:' + pid], mag: 1.6 });
    } else if (!hi) w.arc.hi = { s: s, pts: L.pts, n: nm };
    if (L.pts >= 45) post(C, 'dyn', 'news', line(C, 'dyn', ['🚨 {N} JUST DROPPED {pts}. 🚨', '🧨 {pts} POINTS. {N}. THE DESK IS GOING TO BE LOUD TOMORROW.', '🚨 {N}: {pts} PTS. Somebody check on the {O}.']
      , { N: nm.toUpperCase(), pts: L.pts, O: top.o.name }), { dt: 12, k: 'breaking', bk: 1, rx: { k: 'bignight', p: pid, w: top.t.id, l: top.o.id, pts: L.pts, g: [top.won ? 'won' : 'lost'] }, img: pic(C, 'court', pid, { pose: 'dunk' }), ab: [isMe ? 'me' : 'p:' + pid], g: [isMe ? 'me' : 'p:' + pid], mag: 2.2 });
    // the player himself, when he has an account and something to say
    C.lines.slice(0, 6).forEach(function (l) {
      if (l.me || !hasAcct(l.p) || l.L.pts < 26 || !pReady(C, l.p) || C.R.chance(0.45)) return;
      var sty = pStyle(l.p); if (sty === 'quiet' && C.R.chance(0.8)) return;
      var good = {
        grind: ['Back to work.', 'Not satisfied. 0-0 next game.', 'Film. Lift. Sleep. Repeat.', l.won ? 'Good win. Better tomorrow.' : '{pts} don\'t mean nothing without the W.'],
        emoji: ['🔒🔒🔒', '🏀🔥🙏', '😤😤😤', '💯 {Name}'], cryptic: ['they know.', 'quiet.', '📈', 'hm.'],
        funny: ['my mom texted "nice game" with 4 typos. best review I\'ve gotten all year', 'i would like to thank the rim for its cooperation tonight', 'scored {pts} and still got a parking ticket. humbling league'],
        humble: ['God is good. Great team win. 🙏', 'Teammates made it easy tonight. Love these guys.', 'Grateful. On to the next.'],
        loud: ['{pts} TONIGHT. LET\'S KEEP IT GOING.', 'BIG NIGHT. BIGGER WIN.', 'Felt good out there tonight. More coming.'],   // v32: media trained
        quiet: ['🙏']
      }[sty];
      var P0 = persona(C, l.p), t0 = P0 && l.won && C.R.chance(0.5) ? P0.cat : line(C, 'p:' + l.p.id, good, { pts: l.L.pts, Name: l.t.name });
      if (P0 && P0.habit === 'wins' && !l.won) return;
      if (post(C, 'p:' + l.p.id, 'ana', inVoice(C, l.p, t0), { dt: C.R.int(60, 200), k: 'player', img: playerPic(C, l.p.id, t0, l.L.pts >= 35 ? 'career' : 'night'), ab: ['p:' + l.p.id], rx: { k: l.won ? 'p_big' : 'p_loss', w: l.t.id, l: l.o.id } })) pMark(C, l.p);
    });
  }

  // ---- the analysts react to what actually happened
  function analystNight(C) {
    var st = C.st, my = C.my, P = st.player, b = bias(C), top = C.lines.filter(function (l) { return !l.me; })[0], budget = C.night.po ? 6 : 5, n = 0;
    var take = function () { return n++ < budget; };
    // you, when the night was about you
    if (my && my.L && !my.sat) {
      var L = my.L, great = L.pts >= 30 || my.grade === 'A+' || (my.mvp && L.pts >= 22), good = L.pts >= 22 || /^A/.test(my.grade || ''), bad = /^[DF]/.test(my.grade || '') || (L.fga >= 12 && L.fgm / L.fga < 0.34);
      var M = { me: P.name, P: sur(P.name), pts: L.pts, reb: L.reb, ast: L.ast, fg: fgTxt(L), line: lineTxt(L), opp: my.g.b.name, T: my.g.a.name, rec: recStr(C, my.g.a.id), ts: ts(L) };
      if (great || bad || my.gw) {
        var who = C.R.shuffle(['deac', 'tone', 'tripp', 'duke']).slice(0, great || my.gw ? 2 : 1);
        who.forEach(function (h) { if (take()) hostOnMe(C, h, M, great ? 2 : good ? 1 : bad ? -1 : 0); });
        if (great && C.R.chance(0.55) && take()) post(C, 'eli', 'ana', line(C, 'eli', ['{me} tonight: {pts} points on {ts}% true shooting. League average is about 56. I\'ll let you do the math (I already did, it\'s good). 📊',
          'Everyone will quote the {pts}. I\'d quote the {ts} TS%. Efficient volume is the rarest thing in this sport. 📊',
          '{me}: {line}. Usage up, efficiency up. That isn\'t supposed to happen. My model is having a moment. 📈'], M), { k: 'take', ab: ['me'], g: ['me'], x: { me: 1 } });
        if (bad && C.R.chance(0.4) && take()) post(C, 'dorsey', 'ana', line(C, 'dorsey', ['{me} went {fg} tonight. It happens. What I want to see is him in the gym tomorrow at 7 AM, not on his phone.',
          'Rough one for the young fella {P}. Every great player has had that night. The great ones don\'t have two in a row.',
          'You shoot {fg}, you get to the line, you set screens, you rebound. You find another way to help. {P} has to learn that.'], M), { k: 'take', ab: ['me'], x: { me: -1 } });
      }
    }
    // the night's best performance
    if (top && top.L.pts >= 28 && take()) {
      var L2 = top.L, effOk = ts(L2) >= 57, M2 = { P: top.p.last || sur(top.p.name), p: top.p.name, pts: L2.pts, ast: L2.ast, reb: L2.reb, fg: fgTxt(L2), fga: L2.fga, T: top.t.name, O: top.o.name, rec: recStr(C, top.t.id), ts: ts(L2) };
      var a2 = avg(C, top.p); M2.ppg = a2 ? f1(a2.pts) : '?';
      var pool = effOk ? (L2.ast >= 6 ? ['Everybody\'s going to talk about the {pts} points. Look at the {ast} assists. {P} kept forcing the defense to collapse and then made the right read. That\'s what separates him.',
        '{p}: {pts} and {ast} assists. The scoring gets the headline. The passing is why the {T} {won}.']
        : ['{pts} on {fg} shooting. That is not volume. That is efficiency at volume, and there are maybe a handful of players in this league who can do it.',
          '{p} is averaging {ppg} a night and tonight he gave the {O} {pts}. I don\'t want to hear "underrated" anymore. He is rated. By me. Highly.',
          'Watch {p} tonight and tell me what the {O} were supposed to do. You can\'t go under, you can\'t switch, and he was {fg} from the field. Period.'])
        : ['{p} scored {pts}. It took {fga} shots. I\'m not handing out credit for volume. The {T} {won} in spite of the shot diet, not because of it.',
          '{pts} points, {fg} from the field. Everybody\'s going to post the number. I\'m posting the field goal attempts.'];
      M2.won = top.won ? 'won' : 'lost';
      post(C, 'deac', 'ana', line(C, 'deac', pool, M2), { k: 'take', rx: effOk ? 'praise' : 'overrated', ab: ['p:' + top.p.id], g: ['p:' + top.p.id], mag: 1.3 });
      if (C.R.chance(0.5) && take()) {
        var stp = (top.p.superstar || L2.pts >= 38);
        post(C, 'tone', 'ana', line(C, 'tone', stp ? ['{P} cooked tonight. Put some gravy on it 🍗', 'Young fella {P} with {pts}. I\'m bein\' real, that\'s a problem for the whole league.', '{P} finna have the desk arguing for a week. {pts} piece. No cap. 🔥']
          : ['Lowkey {P} been hoopin\' all year and nobody noticed. {pts} tonight. Unc noticed.', '{P}! {pts}! Somebody tell the {O} the game started. 😂'], M2), { k: 'take', rx: 'praise', ab: ['p:' + top.p.id] });
      }
      // Steele flips on whoever he flipped on last
      steeleOn(C, top);
    }
    // a terrible shooting night somewhere
    var brick = C.lines.filter(function (l) { return !l.me && l.L.fga >= 14 && l.L.fgm / l.L.fga <= 0.3; }).sort(function (a, b) { return (a.L.fgm / a.L.fga) - (b.L.fgm / b.L.fga); })[0];
    if (brick && take()) {
      C.brick = brick;
      var Mb = { P: brick.p.last || sur(brick.p.name), fg: fgTxt(brick.L), O: brick.o.name };
      post(C, 'tone', 'ana', line(C, 'tone', ['{fg} from {P} tonight. Kids\' menu. 🍟', '{P} went {fg}. Nephew. NEPHEW. 😭', 'In my era you shoot {fg}, you walkin\' home from the arena. I\'m bein\' real.', 'Somebody check {P}\'s shoes, ain\'t no way. {fg}. 😂'], Mb), { k: 'take', rx: 'roast', ab: ['p:' + brick.p.id], g: ['p:' + brick.p.id] });
    }
    // the coach / team story of the night: a blowout, an upset, a streak
    var blow = C.G.filter(function (g) { return g.m >= 24; }).sort(function (a, b) { return b.m - a.m; })[0];
    var ups = C.G.filter(function (g) { return g.pW < 0.3; }).sort(function (a, b) { return a.pW - b.pW; })[0];
    if (blow && take()) {
      C.blow = blow;
      var Mw = { W: blow.W.name, L: blow.L.name, m: blow.m, ls: blow.ls, ws: blow.ws, Lc: blow.L.city, coach: blow.L.coach ? blow.L.coach.name : 'the coach' };
      if (C.R.chance(0.5)) post(C, 'dorsey', 'ana', line(C, 'dorsey', ['You lose by {m}, that\'s not a scheme problem. That\'s a want-to problem. {L} locker room should be quiet tonight. It should be.',
        'The {W} pushed the {L} around for 48 minutes. That\'s grown-man basketball. You either answer it or you get used to it.',
        'Giving up {ws} points. When I played, a coach would\'ve locked the doors and turned the lights off. {L}, figure it out.'], Mw), { k: 'take', rx: { k: 'blowout', w: blow.W.id, l: blow.L.id, ws: blow.ws, ls: blow.ls }, ab: ['t:' + blow.L.id], g: ['t:' + blow.L.id], x: { coach: blow.L.id } });
      else post(C, 'deac', 'ana', line(C, 'deac', ['The {L} lost by {m} to the {W}. That\'s not a bad night. That\'s a message. Somebody in that locker room has to answer it.',
        '{m} points. I don\'t care about the schedule, I don\'t care who was tired. A {m}-point loss is a choice the {L} made in the first half.'], Mw), { k: 'take', rx: { k: 'blowout', w: blow.W.id, l: blow.L.id, ws: blow.ws, ls: blow.ls }, ab: ['t:' + blow.L.id], g: ['t:' + blow.L.id], x: { coach: blow.L.id } });
    }
    if (ups && ups !== blow && C.R.chance(0.5) && take()) {
      var tu = ups.top[ups.W === ups.a ? 0 : 1], Mu = { W: ups.W.name, L: ups.L.name, Wc: ups.W.city, s: tu ? tu[1] : ups.W.name, pts: tu ? tu[2] : '', rec: recStr(C, ups.W.id) };
      post(C, 'deac', 'ana', line(C, 'deac', ['Nobody gave the {W} a chance tonight. I didn\'t either. {s} with {pts} and a defense that actually talked to each other. Credit where it\'s due.',
        'The {W} ({rec}) beat the {L}. That\'s not luck. They made the {L} play in the half court and the {L} didn\'t have answers.'], Mu), { k: 'take', rx: { k: 'upset', w: ups.W.id, l: ups.L.id, ws: ups.ws, ls: ups.ls }, ab: ['t:' + ups.W.id], g: ['t:' + ups.W.id] });
      if (C.R.chance(0.6) && take()) post(C, 'tripp', 'ana', line(C, 'tripp', ['called the {W} winning tonight. didnt post it. but i called it. in my heart', 'the {W} are the best team in the league. one game sample. thats all i need',
        'everybody acting surprised the {W} won. i was not surprised. i am never surprised. i was asleep'], Mu), { k: 'take', rx: { k: 'upset', w: ups.W.id, l: ups.L.id, ws: ups.ws, ls: ups.ls }, ab: ['t:' + ups.W.id] });
    }
    var streak = C.G.map(function (g) { return { g: g, t: g.W, s: streakOf(C, g.W.id) }; }).concat(C.G.map(function (g) { return { g: g, t: g.L, s: streakOf(C, g.L.id) }; }))
      .filter(function (x) { return Math.abs(x.s) >= 5 && Math.abs(x.s) % (Math.abs(x.s) >= 9 ? 3 : 2) === 1; }).sort(function (a, b) { return Math.abs(b.s) - Math.abs(a.s); })[0];
    if (streak && take()) {
      C.streak = streak;
      var r = rankMap(C)[streak.t.id] || {}, Ms = { T: streak.t.name, c: streak.t.city, n: Math.abs(streak.s), rank: ord(r.rank || 15), rec: recStr(C, streak.t.id) };
      post(C, 'deac', 'ana', line(C, 'deac', streak.s > 0 ? ['The {T} have won {n} straight. They\'re {rec}, {rank} in the league, and nobody is talking about them. Pay attention.', '{n} in a row for {c}. At some point it stops being a hot stretch and starts being who you are.']
        : ['{n} straight losses for the {T}. At some point you stop looking at the effort and start looking at the roster.', 'The {T} have lost {n} in a row. {rec}. That front office has decisions to make, and they know it.'], Ms),
        { k: 'take', rx: { k: streak.s > 0 ? 'streakW' : 'streakL', w: streak.t.id, n: Math.abs(streak.s) }, ab: ['t:' + streak.t.id], g: ['t:' + streak.t.id], x: streak.s < 0 ? { gm: streak.t.id } : null });
    }
    // Tripp, most nights, about something, sometimes about nothing
    if (C.R.chance(0.72) && take()) trippNight(C, top);
    // Duke, between two thoughts about ribs
    if (C.R.chance(0.55) && take()) {
      var old = b.old && teamT(C, b.old), og = old && C.G.filter(function (g) { return g.a === old || g.b === old; })[0], gg = og || C.R.pick(C.G);
      var Md = { W: gg.W.name, L: gg.L.name, Wc: gg.W.city, city: gg.L.city, m: gg.m, P: top ? (top.p.last || sur(top.p.name)) : gg.W.name, pts: top ? top.L.pts : 0 };
      var react = og ? (og.W === old ? ['My {W} won again. Y\'all can\'t tell me nothin\'.', 'Them {W} boys played hard tonight, I tell you what. That\'s my old team.', '{W} with the dub. Still my team. Always gon\' be my team.']
        : ['My {L} done lost. I ain\'t talkin\' about it.', 'Rough one for my {L}. They\'ll be alright. I reckon.'])
        : gg.m >= 20 ? ['That was one of the worst defensive performances I seen all year from the {L}.', 'The {L} done lost by {m}. Somebody check on \'em.']
          : ['Great win for {Wc} tonight.', 'Lord have mercy, {P} done put up {pts}.', 'Them {W} boys played hard, I tell you what.', 'Good ball game tonight.'];
      post(C, 'duke', 'ana', dukeSay(C, react, Md), { k: 'take', ab: ['t:' + gg.W.id] });
    }
    // the film room: how the night's winner actually got it done
    if (C.R.chance(0.35) && take()) filmRoom(C);
    // the stat nerd on a triple-double or an efficiency outlier
    var td = C.lines.filter(function (l) { return l.L.pts >= 10 && l.L.reb >= 10 && l.L.ast >= 10; })[0];
    if (td && take()) {
      var arc = C.w.arc.td = C.w.arc.td && C.w.arc.td.s === C.season ? C.w.arc.td : { s: C.season, n: {} }, k = td.me ? 'me' : td.p.id;
      arc.n[k] = (arc.n[k] || 0) + 1;
      post(C, 'eli', 'ana', line(C, 'eli', ['Triple-double for {p}: {pts}/{reb}/{ast}. That\'s number {n} this season. Every one of them came {res}. Make of that what you will (I made a spreadsheet).',
        '{p} tonight: {pts}/{reb}/{ast}. Triple-double #{n} on the year. Box score stuffing is undefeated in my heart. 📊'], { p: td.me ? P.name : td.p.name, pts: td.L.pts, reb: td.L.reb, ast: td.L.ast, n: arc.n[k], res: td.won ? 'in a win' : 'in a loss, which, fine' }),
        { k: 'take', rx: 'praise', ab: [td.me ? 'me' : 'p:' + td.p.id] });
    }
    // the loyalist's team played
    var lt = teamT(C, fansOf(st).loyal), lg = lt && C.G.filter(function (g) { return g.a === lt || g.b === lt; })[0];
    if (lg && C.R.chance(0.7)) loyalNight(C, lt, lg);
  }
  function hostOnMe(C, h, M, mood) {
    var op = hostOp(C, h), lean = mood + op * 0.8, x = { me: lean >= 0 ? 1 : -1 };
    var gw = C.my && C.my.gw;
    var pools = {
      deac: gw > 0 ? ['Last shot of the game and {me} wanted it. That tells you more than the {pts} points do.', 'The ball went to {me} with the game on the line and he delivered. I\'ve been skeptical. I\'m writing that down.']
        : gw < 0 ? ['{me} had the last shot and missed it. That\'s not the story. The story is the {fg} that put them in that spot.', 'Missed the game-winner. It happens. What I want to know is whether he wants the next one.']
          : lean >= 1 ? ['{me} tonight: {line}. That\'s not a rookie mistake waiting to happen, that\'s a player. I\'ll say it on the show tomorrow.', 'Everybody will talk about the {pts}. Look at how many times the defense had to send two at {me} before he made the right play. That\'s growth.']
            : lean >= 0 ? ['{me} with {pts} against the {opp}. Good. Now do it against a team that guards.', 'Nice night for {me}. One night. Show me twenty of them and we\'ll talk about the next level.']
              : ['{me}: {fg}. {pts} points. That\'s not good enough, and I said that before tonight.', 'I keep hearing about {me}. Tonight he went {fg}. I\'ll keep watching. I\'m not convinced.'],
      tone: gw > 0 ? ['ICE. {me} with the game on the line. Unc is out his seat 🥶🥶', 'Young fella {P} took the last shot and buried it. That\'s grown. No cap.']
        : gw < 0 ? ['{P} missed the game-winner. Shake it off nephew, we all been there. (I made mine tho 💍💍💍💍)', 'Tough ending for {me}. Keep shootin\' young fella.']
          : lean >= 1 ? ['{me} hoopin\'! {pts} piece! Put some gravy on it 🍗🔥', 'Young fella {P} different. I\'m bein\' real. {line}.'] : lean >= 0 ? ['{P} gave \'em {pts}. Solid. Unc approves. 👍', 'Not bad {P}. Not bad. Lowkey cookin\'.']
            : ['{P} gotta be better. Simple as that. Love the kid tho.', '{fg}? Nephew. NEPHEW. 😭'],
      tripp: lean >= 1 ? ['{me} is HIM. been saying it since draft night. receipts are in my drafts folder', 'top 5 player. {me}. idc about the sample size. i have eyes (two)']
        : lean >= 0 ? ['{me} had {pts} tonight. the {opp} were thinking about dinner but still', '{me} fine. not great. fine. like a sandwich you didnt make yourself']
          : ['{me} scored {pts} against a defense that was legally a suggestion', 'people are gonna overreact to {me}. i will be underreacting. somebody has to'],
      duke: lean >= 0 ? ['That young fella {me} can hoop, I tell you what.', '{me} done put up {pts}. Lord have mercy.'] : ['{me} had a rough one. Happens to the best of us.', 'Young fella {P} gon\' bounce back. I reckon.']
    };
    var text = h === 'duke' ? dukeSay(C, pools.duke, Object.assign({ city: C.my.g.b.city }, M)) : line(C, h, pools[h], M);
    post(C, h, 'ana', text, { k: 'take', rx: gw > 0 || (!gw && lean >= 1) ? 'me_up' : gw < 0 || lean < 0 ? 'me_down' : 'me_talk', ab: ['me'], g: ['me'], x: x, mag: 1.4 });
  }
  function steeleOn(C, top) {
    var w = C.w, s = w.arc.steele = w.arc.steele || {}, L = top.L, nm = top.p.name;
    if (L.pts >= 38 && s.on !== top.p.id && C.R.chance(0.55)) {
      s.on = top.p.id; s.n = nm; s.s = C.season;
      post(C, 'steele', 'ana', line(C, 'steele', ['🚨 I\'M CALLING IT: {N} IS A TOP 3 PLAYER IN THIS LEAGUE. {pts} TONIGHT. SAVE THIS POST.', 'NEW TOP 3. {N}. I DON\'T WANT TO HEAR IT. {pts} POINTS. 🔥🔥', 'IF YOU DON\'T HAVE {N} TOP 5 AFTER TONIGHT YOU ARE NOT A SERIOUS PERSON.'],
        { N: nm.toUpperCase(), pts: L.pts }), { k: 'take', rx: 'praise', ab: ['p:' + top.p.id], g: ['p:' + top.p.id], mag: 1.2 });
    }
    var on = s.on && C.lines.filter(function (l) { return !l.me && l.p.id === s.on; })[0];
    if (on && on.L.fga >= 10 && on.L.fgm / on.L.fga < 0.36 && s.off !== C.key) {
      s.off = C.key; var who = s.n; s.on = null;
      post(C, 'steele', 'ana', line(C, 'steele', ['I\'m OFF {n}. Was never on him. Don\'t look it up.', 'Correction: {n} is not top 3. He was never top 3. Whoever said that should be ashamed. ({fg} tonight.)', '{fg}. I\'m done with {n}. Taking applications for my new top 3.'],
        { n: who, fg: fgTxt(on.L) }), { k: 'take', rx: 'roast', ab: ['p:' + on.p.id], g: ['p:' + on.p.id], mag: 1.3 });
    }
  }
  function trippNight(C, top) {
    var b = bias(C), st = C.st, nem = b.nemesis && findP(C, b.nemesis), guy = b.guy && findP(C, b.guy);
    var nemL = nem && C.lines.filter(function (l) { return !l.me && l.p.id === nem.id; })[0], guyL = guy && C.lines.filter(function (l) { return !l.me && l.p.id === guy.id; })[0];
    var close = C.G.filter(function (g) { return g.m <= 3; })[0], tr = teamRanks(C);
    var mid = st.league.teams.slice().sort(function (a, c) { return (rankMap(C)[a.id] || {}).rank - (rankMap(C)[c.id] || {}).rank; }).slice(8, 22), rt = C.R.pick(mid);
    if (C.R.chance(0.15)) {   // occasionally he's right, and it's annoying
      var g = C.R.pick(C.G), t = g.W, r = tr[t.id] || {};
      var good = [['reb', 'the {T} are {a} in rebounding and {b} in threes made. thats why they keep winning ugly. ok back to nonsense', 'tpm'],
        ['ast', 'ok one real one. the {T} are {a} in assists. nobody on that team is a star and they dont need one. the ball moves. ok thats enough analysis for a year', null],
        ['blk', 'serious for one sec: the {T} are {a} in blocks and teams are taking worse shots because of it. you dont see it in the score. you see it in the shot chart. i read a shot chart once', null]][C.R.int(0, 2)];
      var M0 = { T: t.name, a: ord(r[good[0]] || 10), b: ord(r[good[2] || 'pts'] || 10) };
      post(C, 'tripp', 'ana', fill(good[1], M0), { k: 'take', ab: ['t:' + t.id], hint: 'good' });
      return;
    }
    if (nemL && nemL.L.pts >= 20) return void post(C, 'tripp', 'ana', line(C, 'tripp', ['{n} had {pts}. empty calories. ive had salads with more impact', '{n} {pts} points and i still wouldnt start him in a pickup game at my gym. (i dont go to a gym)', 'everybody loving {n}s {pts} tonight. stat padding is a crime and im the only cop'],
      { n: sur(nem.name), pts: nemL.L.pts }), { k: 'take', rx: 'overrated', ab: ['p:' + nem.id], g: ['p:' + nem.id], mag: 1.3, hint: 'nem' });
    if (guyL) return void post(C, 'tripp', 'ana', line(C, 'tripp', guyL.L.pts >= 14 ? ['{n} {pts} tonight. top 10 player. i will not be taking questions', 'told yall about {n}. {pts} points. the league is scared to admit it', 'im taking {n} over half this league idc. {pts} tonight. look it up (dont)']
      : ['{n} had {pts}. he was saving his legs for something bigger. you wouldnt understand', '{n} only had {pts} because the {o} knew. they KNEW. they sent everybody at him (they did not)'],
      { n: sur(guy.name), pts: guyL.L.pts, o: guyL.o.name }), { k: 'take', rx: guyL.L.pts >= 14 ? 'praise' : null, ab: ['p:' + guy.id], g: ['p:' + guy.id], hint: 'guy' });
    if (close && C.R.chance(0.5)) return void post(C, 'tripp', 'ana', line(C, 'tripp', ['that was NOT a foul. i dont care what the replay says', '{W} by {m}. refs decided that one and i have no evidence', 'the last two minutes of {W}-{L} should be studied by scientists. or by me. im basically a scientist'],
      { W: close.W.name, L: close.L.name, m: close.m }), { k: 'take', ab: ['t:' + close.L.id] });
    var pool = ['im taking the 12th man on the {T} over half the league idc', 'yall are sleeping on the {C} {T}', 'centers should be banned from shooting threes', 'free throws should be worth 3 if you make it look cool',
      'if your coach calls a timeout you already lost', 'every team should have one guy who only takes charges. thats it. thats his whole job', 'the {T} should trade everybody. i didnt look at the roster. i just feel it',
      'unpopular opinion: dunks are worth too much', 'the shot clock is a suggestion and the league knows it', 'rebounds are just missed shots with extra steps', 'no team should be allowed to wear white at home. its arrogant',
      'the best defense is not playing. think about it', 'im starting a petition to move the three point line back. or forward. i havent decided', 'if you shoot 40% from three you should have to shoot 50% from two. thats fairness',
      'the {T} are one trade away. from what i cant say', 'nobody talks about how {nem} has never won a game i watched live. not one'];
    post(C, 'tripp', 'ana', line(C, 'tripp', pool, { T: rt.name, C: rt.city, nem: nem ? sur(nem.name) : 'the best player alive' }), { k: 'take', ab: ['t:' + rt.id], hint: 'take' });
  }
  function filmRoom(C) {
    var g = C.R.pick(C.G.filter(function (x) { return x.m <= 15; }).concat([C.G[0]])), id = identity(C, g.W.id), idL = identity(C, g.L.id);
    if (!id || !id.plays || !id.plays.length) return;
    var star = id.builtAround && id.builtAround[0], play = id.plays[0].name, play2 = (id.plays[1] || id.plays[0]).name;
    var M = { W: g.W.name, L: g.L.name, sch: id.scheme, play: play.toLowerCase(), play2: play2.toLowerCase(), star: star ? star.name : 'their best player', what: star ? star.what : 'make the right play', Lsch: idL ? idL.scheme : 'their scheme' };
    post(C, 'rae', 'ana', line(C, 'rae', ['Film room 🎥 {W} over {L}. It\'s the {play} out of their {sch} look. Watch the weak side: when {star} catches it, the low man has to choose. Choose wrong and it\'s a layup. They chose wrong a lot.',
      'Thread 🎥 The {W} ran {play} until the {L} proved they could stop it. They never did. {star} is built to {what}, and the {L} kept giving him the angle.',
      'Quick film note on {W}-{L}: everybody talks about {star}, but the {play2} action is what broke the {L}. Second side, late closeouts, open corner. Over and over.',
      '🎥 The {L} play {Lsch}. Fine scheme. But you can\'t run it if your bigs don\'t talk on the {play}. The {W} hunted that all night.'], M), { k: 'take', ab: ['t:' + g.W.id, 't:' + g.L.id], x: { coach: g.L.id } });
  }
  function loyalNight(C, lt, g) {
    var won = g.W === lt, opp = won ? g.L : g.W, s = streakOf(C, lt.id), M = { T: lt.name, c: lt.city, O: opp.name, m: g.m, rec: recStr(C, lt.id), coach: lt.coach ? (lt.coach.last || sur(lt.coach.name)) : 'Coach' };
    var me = C.st.player, mine = lt.id === me.teamId, gone = !mine && (me.draft && me.draft.teamId === lt.id);
    var pool = won ? ['WE\'RE NOT LOSING ANOTHER GAME THIS YEAR. {rec}. BOOK IT.', '{T} by {m}. Everybody who doubted us owes me an apology, a written one.', 'Told you. TOLD YOU. The {T} are the best-run franchise in sports and I will not be elaborating.']
      : ['Refs had money on this one. I\'m not saying, I\'m just saying.', 'We were missing our energy tonight. That\'s on the schedule makers. Back-to-backs should be illegal.', 'Down {m}. Fine. The {O} needed it more. We\'re fine. EVERYBODY RELAX.', 'Not one person on the {T} played badly tonight. Except the refs. They\'re not on the {T} but you get it.'];
    if (gone && C.R.chance(0.4)) pool = won ? ['Won without {me}. Just saying. Some of us noticed.'] : ['We miss {me}. There. I said it. I\'m not okay.'];
    if (!won && s <= -4) pool = ['{n} in a row. I\'m not panicking. I\'m concerned. There\'s a difference and I\'ll explain it on the pod.'];
    post(C, 'loyal', 'ana', line(C, 'loyal', pool, Object.assign(M, { me: me.name, n: Math.abs(s) })), { k: 'take', rx: { k: won ? 'fanwin' : 'fanloss', w: lt.id, l: opp.id }, ab: ['t:' + lt.id], x: !won ? null : null });
  }

  // ---- fans of the teams that played
  function fanNight(C) {
    var F = fansOf(C.st), n = 0, max = C.R.int(2, 4);
    var gameOf = function (tid) { return C.G.filter(function (g) { return g.a.id === tid || g.b.id === tid; })[0]; };
    var order = C.R.shuffle(['opt', 'panic', 'gripe', 'ruth', 'party', 'rivA', 'rivB']);
    order.forEach(function (k) {
      if (n >= max) return;
      var g = gameOf(F[k]); if (!g) return;
      var t = teamT(C, F[k]), won = g.W === t, opp = won ? g.L : g.W, top = g.top[g.a === t ? 0 : 1], s = streakOf(C, t.id);
      var M = { T: t.name, O: opp.name, ws: g.ws, ls: g.ls, m: g.m, rec: recStr(C, t.id), P: top ? sur(top[1]) : t.name, pts: top ? top[2] : '', coach: t.coach ? (t.coach.last || sur(t.coach.name)) : 'the coach', n: Math.abs(s) };
      var pool = null;
      if (k === 'opt') pool = won ? ['WE\'RE WINNING IT ALL!!! {ws}-{ls}!!! 🔥🔥', '{rec} and climbing. Book the parade route. I\'m serious.', 'Another W. This team is SPECIAL. I\'ve said that every year but THIS year.']
        : ['We\'re still winning it all. That was a scheduled loss.', 'Lost by {m} but honestly I liked our energy?', 'One loss. Everyone breathe. Title still loading. ⏳'];
      if (k === 'panic') pool = won ? ['ok we\'re back. WE\'RE BACK. (we have been back before)', 'Won but did anyone else see that third quarter?? I need to lie down.']
        : s <= -3 ? ['{n} straight. That\'s it. Season\'s over. Sell the team. Sell the arena.', 'I can\'t do this anymore. (I will be watching Thursday.)'] : ['That\'s it. Season\'s over. {rec}. Trade everyone.', 'Down {m}. I\'m not mad. I\'m just going to stare at a wall for a while.'];
      if (k === 'gripe') pool = won ? ['Won by {m}. Should have been more. {coach} sat the starters too early AGAIN.', 'W but the bench gave up 12 straight in the 2nd. Unacceptable. {rec} means nothing in April.']
        : ['FIRE EVERYBODY. Except {P}. Maybe him too.', 'Lost to the {O}. THE {O}. {coach} out-coached by a guy I\'ve never heard of.'];
      if (k === 'ruth') pool = won ? ['THAT\'S MY BOYS!!! Ruthie is dancing in the kitchen!!! 💛', 'My grandson says we "cooked" them. I don\'t know what that means but I agree!!']
        : ['My boys played their hearts out tonight. Proud of every one of them. 💛', 'We lost but {P} had {pts} and his mother must be so proud.', 'Not our night. I made a pie anyway. Pie doesn\'t care about the score.'];
      if (k === 'party') pool = won ? ['PARTY BUS IS LEAVING 🚌🎉 {T} WIN', '{ws}-{ls}!!! DJ SHUFFLE IS SPINNING TONIGHT 🎧🎉'] : ['smaller party tonight 🎈 still a party', 'L but the bus is still running 🚌 (slowly)'];
      if (k === 'rivA' || k === 'rivB') {
        var rt = teamT(C, k === 'rivA' ? F.rivB : F.rivA), rg = rt && gameOf(rt.id);
        if (rg && rg.L === rt) { pool = ['The {R} lost to the {W} by {m} 😂😂 lol. lmao even.', 'Somebody check on @{rh} after that {R} loss 💀', '{R} fans real quiet tonight huh']; M.R = rt.name; M.W = rg.W.name; M.m = rg.m; M.rh = acct(C.st, 'f:' + (k === 'rivA' ? 'rivB' : 'rivA')).handle; }
        else pool = won ? ['{T} win. As usual. Meanwhile the {R}... 🤭'] : null;
        if (pool && !M.R) M.R = rt ? rt.name : 'other guys';
      }
      if (!pool) return;
      n++;
      var ftx = line(C, 'f:' + k, pool, M), fsc = scnFor(ftx);
      var fimg = fsc && fsc !== 'gym' ? pic(C, 'snap', null, { s: fsc }) : won && (k === 'opt' || k === 'party' || k === 'ruth' || k === 'loyal') && C.R.chance(0.25) ? pic(C, 'arena', null, { a: g.W.id, b: g.L.id, sa: g.ws, sb: g.ls, fin: 1 }) : null;
      var riv = k === 'rivA' || k === 'rivB';
      post(C, 'f:' + k, 'ana', ftx, { k: 'fan', rx: { k: riv ? 'troll' : k === 'gripe' ? 'gripe' : won ? 'fanwin' : 'fanloss', w: t.id, l: riv ? (rt ? rt.id : null) : opp.id }, img: fimg, ab: ['t:' + t.id], x: !won && (k === 'gripe' || k === 'panic') && t.id === C.st.player.teamId ? { coach: t.id } : null });
    });
    // the stan defends his guy; your own stan and hater show up once you are somebody
    var sp = F.stan && findP(C, F.stan), sl = sp && C.lines.filter(function (l) { return !l.me && l.p.id === sp.id; })[0];
    if (sl && C.R.chance(0.6)) post(C, 'f:stan', 'ana', line(C, 'f:stan', sl.L.pts >= 25 ? ['{P} {pts} {reb} {ast}. BEST PLAYER IN THE WORLD AND IT\'S NOT CLOSE.', '{P} did THAT. {pts} points. Where are the haters now??', 'MVP. MVP. MVP. ({pts} tonight btw)']
      : ['{P} was clearly playing through something. Leave him alone. 🙏', '{pts} points is a slump for {P}. Think about that. THINK about it.', 'The refs were not letting {P} play tonight. Disgraceful.'],
      { P: sur(sp.name), pts: sl.L.pts, reb: sl.L.reb, ast: sl.L.ast }), { k: 'fan', rx: 'stan', ab: ['p:' + sp.id] });
    var me = C.my, P = C.st.player;
    if (me && me.L && !me.sat) {
      var big = (P.fans || 0) >= 60000 || (P.fame || 0) >= 18, L = me.L, Mm = { P: sur(P.name).toUpperCase(), me: P.name, pts: L.pts, fg: fgTxt(L) };
      if (big && (L.pts >= 22 || me.gw > 0) && C.R.chance(0.75)) post(C, 'f:mestan', 'ana', line(C, 'f:mestan', ['{P} DID THAT 🔥 {pts} PIECE. WE TOLD Y\'ALL.', 'Turn notifications on for {me} because he\'s not stopping. {pts} tonight. 🔥', 'Respect the name: {me}. {pts}. Day ones know.'], Mm), { k: 'fan', ab: ['me'], x: { me: 1 } });
      if (big && (/^[DF]/.test(me.grade || '') || me.gw < 0) && C.R.chance(0.7)) post(C, 'f:mestan', 'ana', line(C, 'f:mestan', ['Off night. We ride at dawn. 🫡', 'One game. ONE. Relax. {me} will be fine.'], Mm), { k: 'fan', ab: ['me'] });
      var hate = (P.fame || 0) >= 22 || ((P.fame || 0) >= 10 && /^[DF]/.test(me.grade || ''));
      if (hate && C.R.chance(0.6)) post(C, 'f:hater', 'ana', line(C, 'f:hater', /^[DF]/.test(me.grade || '') || me.gw < 0 ? ['{pts} on {fg}. Remind me why he\'s on billboards?', 'Day 1 of asking the {me} fans to explain tonight. I\'ll wait.', 'He missed the big one. Who could have predicted this? (me. I predicted it.)']
        : L.pts >= 25 ? ['ok fine. one good game. we\'ll see.', '{pts} against THAT defense? My cousin would\'ve had 20.'] : ['Still waiting for the {me} breakout. Still waiting.'], Mm), { k: 'fan', ab: ['me'], x: { me: -1 } });
    }
    if (C.R.chance(0.35)) {
      var g2 = C.R.pick(C.G.filter(function (g) { return !g.mine; }).concat([C.G[0]])), t2 = g2.top[g2.W === g2.a ? 0 : 1];
      if (t2) post(C, 'lp', 'ana', line(C, 'lp', ['Watched {L} vs {W} at 11 PM. {s} had {pts}. Nobody saw it. I saw it. 🫡', 'If you skipped {W}-{L} tonight, you missed {s} going for {pts}. That\'s on you.', '{W} {ws}, {L} {ls}. Great game. Nobody will remember it. That\'s why I\'m here.'],
        { L: g2.L.name, W: g2.W.name, s: t2[1], pts: t2[2], ws: g2.ws, ls: g2.ls }), { k: 'fan', ab: ['t:' + g2.W.id] });
    }
  }

  // ---- memes: something actually happened, and the internet noticed
  function memeNight(C) {
    var n = 0, max = C.R.int(1, 2), P = C.st.player, me = C.my;
    var can = function () { return n < max; };
    if (me && me.gw < 0 && can()) { n++; post(C, 'memes', 'meme', line(C, 'memes', ['{P} with the game on the line:', 'Every {T} fan when the ball left {P}\'s hands:', 'The rim when {P} took the last shot:'], { P: sur(P.name), T: me.g.a.name }),
      { k: 'meme', img: memeImg(C, 'clank', 'me', { t1: sur(P.name).toUpperCase() + ' AT THE BUZZER', t2: 'CLANK.' }), ab: ['me'], g: ['me'], x: { me: -1 }, mag: 1.8 }); }
    if (me && me.gw > 0 && can()) { n++; post(C, 'memes', 'meme', line(C, 'memes', ['{P} when the game is on the line:', 'Ice in the veins. {P} at the buzzer.', 'The {O} bench after {P} hit that:'], { P: sur(P.name), O: me.g.b.name }),
      { k: 'meme', img: memeImg(C, 'him', 'me', { t1: 'COLD', t2: 'BLOODED' }), ab: ['me'], g: ['me'], x: { me: 1 }, mag: 2 }); }
    if (me && me.L && !me.sat && me.L.pts >= 35 && can()) { n++; post(C, 'memes', 'meme', line(C, 'memes', ['{P} after his {pts}th point tonight:', '{O} defense trying to guard {P}:', 'POV: you\'re the {O} and {P} has {pts}'], { P: sur(P.name), pts: me.L.pts, O: me.g.b.name }),
      { k: 'meme', img: memeImg(C, 'him', 'me', { t1: 'HE\'S', t2: 'HIM' }), ab: ['me'], g: ['me'], x: { me: 1 }, mag: 2 }); }
    if (me && me.L && !me.sat && me.L.fga >= 12 && me.L.fgm / me.L.fga < 0.32 && can()) { n++; post(C, 'brick', 'meme', fill('{P} tonight: {fg} 🧱🧱🧱', { P: P.name, fg: fgTxt(me.L) }),
      { k: 'meme', img: memeImg(C, 'brick', 'me', { t1: sur(P.name).toUpperCase() + ' TONIGHT', t2: me.L.fgm + '-FOR-' + me.L.fga }), ab: ['me'], g: ['me'], x: { me: -1 }, mag: 1.6 }); }
    if (C.brick && can()) {
      var b = C.brick; n++;
      post(C, C.R.chance(0.5) ? 'brick' : 'memes', 'meme', line(C, 'brickm', ['{P} tonight: {fg} 🧱🧱🧱', '{P} applying for a construction license after going {fg}:', 'The {O} building a statue of {P} after tonight ({fg})', 'Bricklayers union welcoming {P} after a {fg} night 🧱'], { P: b.p.name, fg: fgTxt(b.L), O: b.o.name }),
        { k: 'meme', rx: 'memeroast', img: memeImg(C, 'brick', b.p.id, { t1: (b.p.last || sur(b.p.name)).toUpperCase(), t2: b.L.fgm + '-FOR-' + b.L.fga }), ab: ['p:' + b.p.id], g: ['p:' + b.p.id], x: b.t.id === C.st.player.teamId ? { mate: b.p.id } : null, mag: 1.5 });
    }
    var top = C.lines.filter(function (l) { return !l.me; })[0];
    if (top && top.L.pts >= 40 && can()) { n++; post(C, 'bench', 'meme', line(C, 'bench', ['nobody:\nthe {O} defense guarding {P}: 🚪', 'the {O} coaching staff watching {P} score {pts}: 🧍', '{P} tonight: 🗣️ "who\'s guarding me" {O}: 🦗', 'me: I can guard {P}\n{P}: {pts} points\nme: I can not guard {P}'],
      { P: top.p.last || sur(top.p.name), pts: top.L.pts, O: top.o.name }), { k: 'meme', ab: ['p:' + top.p.id], g: ['p:' + top.p.id], mag: 1.6 }); }
    if (C.blow && can()) { n++; var g = C.blow; post(C, 'memes', 'meme', line(C, 'memes', ['{L} fans at halftime:', '{L} fans leaving in the 3rd quarter like', 'The {L} after the first quarter tonight:'], { L: g.L.name }),
      { k: 'meme', img: { m: 'board', a: g.W.id, b: g.L.id, sa: g.ws, sb: g.ls, t1: g.L.name.toUpperCase() + ' FANS', t2: 'HEADING FOR THE EXITS' }, ab: ['t:' + g.L.id], g: ['t:' + g.L.id], x: { coach: g.L.id }, mag: 1.4 }); }
    if (C.streak && C.streak.s <= -5 && can()) { n++; var t = C.streak.t; post(C, 'bench', 'meme', line(C, 'bench', ['{T} losing streak hits {n}. at this point it\'s a lifestyle 😭', '{T} fans checking the standings for the {n}th straight day: 🧍', '{T}: loses {n} straight\n{T} PR team: "we\'re building something"'], { T: t.name, n: Math.abs(C.streak.s) }),
      { k: 'meme', img: { m: 'cry', tid: t.id, t1: t.name.toUpperCase() + ' FANS', t2: 'LOSS #' + Math.abs(C.streak.s) + ' IN A ROW' }, ab: ['t:' + t.id], g: ['t:' + t.id], x: { gm: t.id }, mag: 1.3 }); }
  }
  // a meme picture spec: the real player's look (kept with the post, so the picture survives a trade or a retirement)
  function memeImg(C, m, pid, o) {
    var lk = lookOf(C, pid), x = { m: m, pid: pid };
    if (lk) { x.look = lk.look; x.num = lk.num; x.tid = lk.tid; }
    for (var k in o) x[k] = o[k];
    return x;
  }

  // ---- DYNAMITE: the picks, the cone, Tripp's Take, Duke's Vault, who changed their mind about you
  function dynNight(C) {
    var m = C.st.dyn, p = m && m.post; if (!p || p.key !== C.night.key) return;
    var P = C.st.player, recs = m.rec || {};
    if (p.bet && p.bet.loser) {
      var nmL = { deac: 'Deacon', tone: 'Big Tone', tripp: 'Tripp', duke: 'Duke' };
      post(C, 'dyn', 'news', line(C, 'dyn', ['🚦 CONE WATCH: {L} lost the bet to {W} and will be wearing the cone on the next DYNAMITE.', 'The bet is settled. {L} lost. The cone has been pressed and steamed. 🚦 Next show on HTV.'], { L: nmL[p.bet.loser], W: nmL[p.bet.winner] }), { dt: 70, k: 'official', rx: 'show', ab: [], g: ['#ConeWatch'] });
      var lp = { tripp: ['i lost the bet. the cone is a hat. hats are fashion. see you all tomorrow (in fashion)', 'the bet was rigged and the cone doesnt fit my head. both of these are facts'],
        deac: ['I lost a bet. I will wear the cone. I will not be discussing it.', 'For the record: the bet was correct, the game was wrong. I will wear the cone anyway. I have integrity.'],
        tone: ['Unc wearing the cone tomorrow 😂 Duke already laughing, I can hear him from here', 'Lost the bet. Cone tomorrow. Bro the cone smaller than my ring box.'],
        duke: ['Lord have mercy, the cone again. My grandbaby gon\' see this.', 'I ain\'t wearin\' no— alright fine. I\'m wearin\' it.'] }[p.bet.loser];
      if (lp) post(C, p.bet.loser, 'ana', line(C, p.bet.loser, lp), { dt: 95, k: 'take', rx: 'show', g: ['#ConeWatch'] });
      if (C.R.chance(0.5)) post(C, 'memes', 'meme', fill('{L} on the way to the studio tomorrow:', { L: nmL[p.bet.loser] }), { dt: 140, k: 'meme', img: { m: 'cone', w: p.bet.loser, t1: nmL[p.bet.loser].toUpperCase(), t2: 'DRESSED FOR WORK' }, g: ['#ConeWatch'], mag: 1.5 });
    }
    if (p.tt && C.R.chance(0.8)) post(C, 'tripp', 'ana', line(C, 'tripp', p.tt.hit ? ['my take hit. nobody will clip this. the media is scared of me (i am the media)', 'TRIPPS TAKE: correct. again. i would like an apology from everyone at the desk and also my mom', 'take hit. {what}. write it down. carve it into something']
      : ['my take missed. {what}. the take was right, the game was wrong', 'the take didnt hit but it was spiritually correct', 'i was early on that take. early is not wrong. early is visionary'], { what: p.tt.what }), { dt: 110, k: 'take', rx: p.tt.hit ? 'pickhit' : 'pickmiss', g: ['#TrippsTake'] });
    if (p.vault && C.R.chance(0.6)) post(C, 'duke', 'ana', dukeSay(C, p.vault.ok ? ['My Vault pick came through! LOCK IT IN THE VAULT!', 'The Vault is {rec} now. I\'m just sayin\'.'] : ['The Vault leaked tonight.', 'Vault pick didn\'t hit. The Vault is under review.'],
      { rec: p.vault.rec ? p.vault.rec.join('-') : '', city: C.mine.b.city }), { dt: 120, k: 'take', rx: p.vault.ok ? 'pickhit' : 'pickmiss', g: ['#DukesVault'] });
    (p.conv || []).forEach(function (cv) {
      var up = cv.to === 'up', pools = {
        deac: up ? ['Alright. I\'ve seen enough. I\'m in on {me}. I said it on the show and I\'ll put my name on it here.'] : ['I wanted to believe in {me}. I\'ve seen enough for now. Prove me wrong.'],
        tone: up ? ['Unc officially on the {P} bandwagon 🚌 Save me a seat young fella'] : ['Love {P} but I\'m off the bandwagon for now. Gotta earn it back nephew.'],
        duke: up ? ['I\'m a {P} guy now. I reckon I always was.'] : ['I done changed my mind on {P}. For now.'],
        tripp: up ? ['ok fine. {me} is good. i will be insufferable about this'] : ['im off {me}. i was on him for too long. 4 days']
      }[cv.who];
      if (pools) post(C, cv.who, 'ana', line(C, cv.who, pools, { me: P.name, P: sur(P.name) }), { dt: 130, k: 'take', ab: ['me'], g: ['me'], x: { me: up ? 1 : -1 }, mag: 1.4 });
    });
    // the pick records, once in a while
    if (C.R.chance(0.22) && recs.deac) {
      var dw = recs.deac[0], dl = recs.deac[1], tw2 = recs.tripp ? recs.tripp[0] : 0, tl2 = recs.tripp ? recs.tripp[1] : 0;
      if (dw + dl >= 6) post(C, dw >= dl ? 'deac' : 'tripp', 'ana', dw >= dl ? fill('{w}-{l} on picks this season. Some of us do our homework. @TrippTakes is {tw}-{tl}. Just putting it out there.', { w: dw, l: dl, tw: tw2, tl: tl2 })
        : fill('deacon is {w}-{l} on picks. thats called being wrong with confidence. i would know', { w: dw, l: dl }), { dt: 150, k: 'take', g: ['#DYNAMITE'] });
    }
  }

  // ------------------------------------------------------------------ v32 THE PLAYERS POST ON THEIR OWN (Shine)
  // "Players should also tweet unprovoked… I don't want the league to revolve around the player." Every player with an
  // account (stars always, others about 4 in 10, see hasAcct) talks about his own life in the league: his night, his
  // teammates, his team's streak, the man he's guarding tomorrow, his contract year, his first season or his fifteenth.
  // All of it is read from what really happened (box lines, standings, the slate, contracts). Each post is in his own
  // voice (pStyle: grind, emoji, cryptic, funny, humble, loud, quiet), and teammates sometimes answer underneath.
  var PV = {
    win: {
      grind: ['Good win. Back at it tomorrow.', 'W. Film in the morning.', 'Win the day. {pts} and a W, now back to work.'],
      emoji: ['W 🧹🔥', '{Name} 💯💯', '😤🏀✅'], cryptic: ['📈', 'told you.', 'more.'],
      funny: ['we won and I didn\'t trip on the way to the bench. two wins tonight', 'postgame meal was cold but the W was hot', 'coach said "good job" to me. I\'m framing it'],
      humble: ['Team win. Proud of these guys. 🙏', 'God is good. Great effort from everybody tonight.', 'Thank you {city} for the energy tonight. 🙏'],
      loud: ['BIG WIN. {Name} DIFFERENT THIS YEAR.', 'W! On to the next one.'], quiet: ['W.', '🙏']
    },
    loss: {
      grind: ['Lost. On me. Back in the gym tonight.', 'Not good enough. We fix it tomorrow.'], emoji: ['😤😤', '🫠'], cryptic: ['…', 'noted.', 'remember this.'],
      funny: ['I would like to formally apologize to the rim. we will talk later', 'tough loss. the hotel cookies better be warm'],
      humble: ['Tough one. We\'ll learn from it. Love this group.', 'Credit to the {Opp}. We\'ll be better.'], loud: ['One game. We\'ll be fine.', 'We\'ll see them again.'], quiet: ['onto the next.']
    },
    bad: {
      grind: ['{fgm}-for-{fga}. That\'s on me. Gym. Now.', 'Shot it bad tonight. Not happening twice.'], emoji: ['🧱🧱🧱 my bad', '😶'], cryptic: ['it\'ll come back.', 'quiet night. loud week coming.'],
      funny: ['{fgm} for {fga}. my shot is in witness protection', 'went {fgm}-for-{fga}. somebody check the rim for a lid'], humble: ['I owe my teammates a better game. Next one.', 'Didn\'t have it tonight. I\'ll be better for y\'all.'],
      loud: ['BAD NIGHT. IT HAPPENS. NEXT ONE.'], quiet: ['next one.']
    },
    mate: {
      grind: ['{Mate} was locked in tonight. That\'s the work.', 'Shoutout {Mate}. {mpts} and he earned every one.'], emoji: ['{MATE} 🔥🔥🔥', '{Mate} COOKING 👨‍🍳🔥'], cryptic: ['{Mate}. 👀'],
      funny: ['{Mate} scored {mpts} and still made me carry the bags. unbelievable', '{Mate} had {mpts} and won\'t stop talking about it. please trade him (don\'t)'],
      humble: ['So proud of my brother {Mate}. {mpts} tonight. 🙏', 'Hoop with guys like {Mate} and it\'s easy. Love you bro.'], loud: ['{MATE} IS THAT GUY. {mpts}!!! PUT RESPECT ON IT', 'NOBODY GUARDING {MATE}. NOBODY.'], quiet: ['{Mate} 🔥']
    },
    streakW: {
      grind: ['{n} straight. Means nothing. Next one.', '{n} in a row. Don\'t look up. Keep working.'], emoji: ['{n} 🧹🧹🧹', '{n} STRAIGHT 🔥🔥'], cryptic: ['{n}.', 'quiet streak.'],
      funny: ['{n} straight wins. I\'m not changing my socks until we lose. the team has been notified', '{n} in a row. nobody tell us we\'re good, it\'ll ruin it'],
      humble: ['{n} straight. Locker room is special right now. 🙏'], loud: ['{n} STRAIGHT. KEEP IT ROLLING.', '{rec} AND HUNGRY.'], quiet: ['{n}.']
    },
    streakL: {
      grind: ['{n} straight. Nobody\'s coming to save us. We fix it.', 'We\'re better than {rec}. Prove it.'], emoji: ['😤😤😤', '🙏🫡'], cryptic: ['the storm before the calm.', '…'],
      funny: ['lost {n} straight. I tried everything. I even wore my socks inside out. the socks are not the problem', 'team meeting tomorrow. I\'m bringing snacks. that\'s my plan'],
      humble: ['Rough stretch. We stick together. Thank you for sticking with us, {city}.'], loud: ['{n} STRAIGHT. WE\'LL TURN IT AROUND.'], quiet: ['together.']
    },
    career: {
      grind: ['{pts}. Career high. The 6 AMs paid off.', 'Career night. Back in the gym tomorrow anyway.'], emoji: ['{pts}?!?! 😭😭🔥', 'CAREER HIGH 🙏🏀💯'], cryptic: ['{pts}.', 'they weren\'t watching. now they are.'],
      funny: ['scored {pts}. my mom already ordered a cake with my face on it. it looks nothing like me', '{pts} points and I still can\'t get a table at the good restaurant'],
      humble: ['Career high, but it\'s the W that matters. Thank you God 🙏'], loud: ['CAREER HIGH {pts}. THIS IS JUST THE START.'], quiet: ['🙏 {pts}']
    }
  };
  // between games: his own life
  var PD = {
    cyear: { grind: ['Contract year. Head down.', 'Every possession counts this year. Locked in.'], emoji: ['📝🔒😤'], cryptic: ['this year.', 'everything is an audition.'],
      funny: ['contract year means I\'m suddenly very good at drawing charges', 'my agent texted "have a good game" with 11 exclamation points. contract year is stressful'],
      humble: ['Not thinking about the contract. Just grateful to play.'], loud: ['Contract year. Watch the work.'], quiet: ['🔒'] },
    rookie: { grind: ['Rookie year. Still the first one in the gym.'], emoji: ['rookie szn 🏀🙏'], cryptic: ['year one.'], funny: ['rookie duties update: I have now bought donuts for the team 14 times. please send help', 'still not used to people asking for my autograph. I keep signing my full legal name'],
      humble: ['Living my dream every day. Never take it for granted. 🙏'], loud: ['ROOKIE YEAR. JUST GETTING STARTED.'], quiet: ['year one. 🙏'] },
    vet: { grind: ['Year {yr}. Still the first one in.', 'Year {yr}. Ice baths are my best friend now.'], emoji: ['year {yr} 👴🏀🔥'], cryptic: ['still here.'], funny: ['year {yr}. the rookies asked me what a DVD is. I\'m retiring tonight (I\'m not)', 'year {yr} in this league and my knees have their own agent now'],
      humble: ['Year {yr}. Blessed to still be doing this. 🙏'], loud: ['YEAR {yr}. STILL HERE. STILL HUNGRY.'], quiet: ['year {yr}.'] },
    tonight: { grind: ['{Opp} tonight. Let\'s work.', 'Game day. {Opp}. Locked in.'], emoji: ['{Opp} 👀👀', 'GAME DAY 🏀🔥'], cryptic: ['tonight.', '7:30.'], funny: ['game day. pregame nap was elite. 10/10 would nap again', 'about to play the {Opp}. ate a whole pizza at noon. bold strategy'],
      humble: ['Game day. Thank you God for another one. 🙏'], loud: ['{Opp} TONIGHT. LET\'S GO.', 'GAME DAY. LET\'S WORK.'], quiet: ['locked in.'] },
    brag: { loud: ['{ppg} a night. Just getting started.'], grind: ['{ppg} a night isn\'t enough. More.'], funny: ['averaging {ppg} and my dad still tells me to "follow through"'], emoji: ['{ppg} 📈📈'],
      humble: ['Just trying to help us win. Grateful for the opportunity.'], cryptic: ['📈'], quiet: [] }
  };
  // a star calling out tomorrow's matchup, and the other one answering
  var CALL = ['Been waiting on this one. {Other}, see you tonight. Respect.', '{Other}. Tonight. Always a battle. 🤝', 'Big fan of {Other}. Not tonight though. 😤'];
  var CALL_BACK = ['see you at 7:30 🤝', 'respect. let\'s get it.', 'always love the battle 🤝', 'I\'ll be there.'];
  var MATE_RX = ['🔥🔥🔥', 'that\'s my guy 🫡', 'HIM', 'love you bro 🙏', 'facts', 'lol', 'big bro!!', '💯'];
  // Shine: "players shouldn't tweet too often". Each player posts on his own at most once every few of your games
  // (PCD games; stars a little more often), and only a few a night across the whole league.
  var PCD = 10, PCD_STAR = 6;
  function gameN(C) { return (C.w.arc && C.w.arc.gn) || 0; }
  function pReady(C, p) { var m = C.w.arc.pcd || {}, last = m[p.id]; return last == null || gameN(C) - last >= (p.superstar || p.star ? PCD_STAR : PCD); }
  function pMark(C, p) {
    var m = C.w.arc.pcd = C.w.arc.pcd || {}, g = gameN(C); m[p.id] = g;
    if (g % 20 === 0) Object.keys(m).forEach(function (k) { if (g - m[k] > PCD * 2) delete m[k]; });
  }
  // ---- Shine: "the top 25 should have their own personalities". The league's top 25 (the same list and the same
  // order as the Top 25 page and their bios, 02b-bio.js) each get a life of their own on top of their voice: the hobby
  // his bio names (he posts about it on off days), a catchphrase after his good nights, a sign-off some of them put on
  // everything, and a habit (some only post after wins, some thank the city every time, some go quiet in the playoffs).
  // All of it comes from his id, so the same player is the same person every season and through a reload.
  var HOBBY_POST = [
    ['Daddy-daughter breakfast before shootaround. She picked the pancakes. She always picks the pancakes 👧', 'My daughter told me I travel too much. She meant on the court.'],
    ['Took the boys to the park. Got crossed by a 7 year old.', 'Both my sons want to be point guards. Lord help me.'],
    ['Dog walk before the game. He has more energy than our whole bench 🐕', 'My dog ate my game shoes. Playing in the backups tonight.'],
    ['Cat knocked my water off the table at 5am. Love her though 🐈', 'Came home after the road trip and the cat acted like she\'s never seen me.'],
    ['Date night after the game. She picked the restaurant. I picked dessert. Teamwork.', 'Family dinner night. Best part of the week.'],
    ['Copped a pair I\'ve been chasing since I was 12 👟', 'New pickups for the road trip. Don\'t ask how many pairs I packed.'],
    ['Made shrimp scampi for the team. They\'re calling me Chef now 🍳', 'Meal prepped for the whole road trip. Four days of chicken and rice. Discipline.'],
    ['Found a coffee spot on the road trip that changed my life ☕', 'The hotel coffee is a crime. Bringing my own grinder from now on.'],
    ['Made a beat on the bus ride. Dropping it when we clinch 🎹', 'Studio after the game. Different kind of reps.'],
    ['Off day = lake day. Caught nothing. Perfect day 🎣', 'Biggest catch of the year this morning. Not posting the picture. Y\'all wouldn\'t believe me.'],
    ['Finished another season of my show on the flight. No spoilers 📺', 'Rewatching my favorite series for the fourth time. Don\'t judge me.'],
    ['Book 31 of the year finished on the bus 📚', 'Team book club is just me. Still counts.'],
    ['Watered all 40 plants before the road trip. Pray for them 🪴', 'New plant. Named it after our backup center.'],
    ['Bowled a 241 on the off day 🎳', 'Team bowling night. I\'m still undefeated.'],
    ['Golf on the off day. Lost four balls. Found one. Net loss ⛳', 'My golf swing is a crime and I\'m at peace with it.'],
    ['Ranked up last night. Don\'t tell coach how late 🎮', 'Teammates keep challenging me online. They keep losing.'],
    ['Watched three movies on the flight. Two were great. One was about a dog. I cried 🎬', 'Movie night with the team. I picked. They hated it.'],
    ['Learned a new song on the guitar. Three chords. Big moment 🎸', 'Guitar on the bus. Nobody asked. Playing anyway.'],
    ['Won a game of chess on the plane in 14 moves ♟️', 'Chess is just pick-and-roll with horses.'],
    ['Fit check for the tunnel walk tomorrow. It\'s a statement.', 'Somebody asked if my coat was a blanket. It\'s couture.'],
    ['Flight lesson on the off day. The pilot said I\'m "very confident". I think that was a warning ✈️', 'Logged two more flight hours. One day I\'m flying the team plane.'],
    ['Found a record store on the road trip. Spent too long and too much.', 'New vinyl on the turntable before the game. Pregame ritual.'],
    ['Finished the hard sudoku on the plane. Undefeated.', 'Sudoku before the game keeps me sharp. Don\'t laugh.'],
    ['Took the old car out on the off day. Still runs like a dream 🏎️', 'Car show this weekend if anybody wants to see me talk about engines for six hours.'],
    ['Wrote something on the flight. Keeping it for Sunday.', 'Poetry is just film study for feelings.'],
    ['Painted something on the off day. Nobody knows what it is. Including me 🎨', 'New painting is up in the locker room. Teammates are "processing" it.'],
    ['Pulled a rookie card of myself in a pack. Very strange feeling.', 'Card show this weekend. Looking for a 1990s holo. Help.'],
    ['Spades night on the plane. Carried my partner. As always ♠️', 'Never play spades with our trainer. He cheats. Allegedly.'],
    ['Grill was going all afternoon. Ribs for the whole team 🔥', 'Somebody said gas grills are fine. Blocked.'],
    ['Ice cream review: the place by the arena is a 7/10. Generous 🍦', 'Rating the ice cream in every road city. Tonight: very promising.'],
    ['New watch for the road trip. Telling time has never been this expensive ⌚', 'Watch collectors know. Everybody else: it\'s a watch.'],
    ['Practiced my Spanish with the hotel staff today. Progress.', 'Ordered dinner fully in Spanish. Got exactly what I wanted. Huge.'],
    ['Took my camera out on the off day. City looks good in the morning light 📷', 'Road trip photo dump coming. Mostly hotel hallways.'],
    ['Hiked before the road trip. Legs feel great. Coach says no more hiking 🥾', 'Found a trail by the arena. Ten out of ten.'],
    ['Saw a red-tailed hawk from the hotel window. Best part of the road trip 🐦', 'Bird count for the season: 41. Some of you aren\'t ready for this conversation.'],
    ['Mom made Sunday dinner. That\'s the best meal in the league and it\'s not close.', 'Called my mom before the game. Every game. Never changing.'],
    ['Took my nephews to the arcade. They took all my tickets.', 'My niece made me a poster for tonight. Best thing I own.'],
    ['Pickleball on the off day. I am a menace. I have been asked to leave.', 'Pickleball tournament this weekend. I will not be taking it easy on anybody.'],
    ['Cut a teammate\'s hair before the game. He looks great. I take full credit 💈', 'Lined up three teammates on the bus. Open for business.'],
    ['Bought a remote control car. I\'m an adult. I\'m allowed 🧸', 'Fought my little cousin for the last juice box. Won. No regrets.'],
    ['1000 piece puzzle done on the road trip 🧩', 'Started a puzzle on the plane. The turbulence is my enemy now.'],
    ['Came by the coffee shop on the off day. Made a latte. It was bad. They kept me anyway ☕', 'If you\'re in town, the coffee shop is open. I\'m probably not working there. Please don\'t ask.'],
    ['Sketched a new colorway on the bus. Someday 👟', 'Designing a shoe on the off day. It\'s mostly laces right now.']
  ];
  // the league's own stars have hand-written bios (02b-bio.js HAND_BIO): their off days follow them
  var HAND_POST = {
    'Jericho Vance': ['Watched a courtroom drama on the flight. I would have won that case. ⚖️', 'Objection: our bench minutes. Sustained.', 'Closing argument tonight: two ends of the floor. Case closed.'],
    'Kingston Blaze': ['Free throws are free for a reason. 200 after practice. 👑', 'The crown is heavy. The bucket is not.', 'Got buckets in my dreams last night. Woke up and kept going.'],
    'Atlas Brandvold': ['Finished a walnut table in the shop on the off day 🪵', 'Dog thinks the new bookshelf is his. He\'s right 🐕', 'Woodshop, dog walk, nap. Perfect off day.'],
    'Dashiell Quintero': ['Coffee before film. Every single day. ☕', 'Found the best espresso on the road trip. Not telling y\'all where.', 'Two shots, black. Then the film. Then the gym. 💨'],
    'Orion Castellanos': ['Clear sky tonight. Telescope out on the balcony 🔭✨', 'Lost at chess to our trainer again. Working on it.', 'If they ever send a hooper to space I\'m packed ✨🚀'],
    'Ezekiel Holloway': ['.', '..', '—'],
    'Cassius Delacroix': ['New jazz record on the turntable before the game. Monk this time.', 'Wrote thank-you notes with the new fountain pen. Ink was green. Bold choice.', 'A good pass is just a good sentence. Ask anybody.'],
    'Thaddeus Nwankwo': ['MAMA MADE JOLLOF FOR THE TEAM ⚡', 'Called my mom before the game. Every game. ⚡', 'BLOCK PARTY TONIGHT. EVERYBODY INVITED. ⚡'],
    'Jaxon Ridley': ['Got asked if I was a ball boy at the hotel. Short king energy only 🚀', 'Hit my head on nothing today. Perks.', 'They measured me again. Still 5\'11" on a good day 🚀'],
    'Dmitri Volkonsky': ['Chess on the plane. Won in 22 moves. Rating still classified 🧊', 'Quiet morning. Tea. Chess. Threes later.', 'Someone asked why a seven-footer shoots threes. Because I can 🧊'],
    'Malachi Sterling': ['Gym after you leave 🌙', '1 AM shooting session. Lights off, nets still moving.', 'Iso is an art form. The gym is the studio 🌙'],
    'Amari Whitfield': ['👻', 'You won\'t see me coming. You never do 👻', 'Ankle tape sales are up. Unrelated 👻'],
    'Rocco Valentino': ['Nonna\'s meatballs for the whole team tonight. Undefeated recipe.', 'Sunday sauce on the stove since 7 AM. Don\'t talk to me.', 'Somebody brought store-bought meatballs to team dinner. We don\'t talk to him anymore.'],
    'Kenji Moriyama': ['Ramen rank update: the spot by the arena is now #3 in the league 🍜', 'Road trip ramen tour, city 4 of 6. Rankings coming.', 'Unofficial ramen ranker. Very official opinions 🗡️'],
    'Phoenix Abernathy': ['New pairs came in. Closet is officially out of room 👟🔥', 'Need a bigger house for the sneakers. Not joking.', 'Dunk first, post the fit later 🔥']
  };
  var CATCH = ['Business as usual.', 'Another day at the office 💼', 'Tell \'em.', 'Next.', 'Sheesh.', 'Same time next game.', 'We locked in.', 'Light work.', 'Just hoopin.', 'Different gravy.',
    'Keep the change.', 'Easy money.', 'Clock in. Clock out.', 'Too smooth.', 'Stay tuned.', 'Run it back.', 'That\'s that.', 'Nothing new.', 'Built different.', 'Say less.'];
  var SIGNOFF = ['🦅', '🐐?', '#{Last}Szn', '— #{num}', '🫡', '💫', '#StayReady', '🧊', '#{Abbr}Up', '🌹', '#OneOfOne', '🙏🏾', '#Different', '⚡', '#KeepClimbing'];
  var HABITS = ['wins', 'thanks', 'plain', 'plain', 'quietpo', 'plain', 'thanks', 'wins'];
  // who has one: the league's top 25 the first time Tweeter sees it (a fresh league: its starting stars), kept for good in
  // st.tw.arc.og25 so they stay themselves even after they slip, plus anybody in this season's top 25
  function og25(C) {
    var a = C.w.arc;
    if (!a.og25) { var all = []; C.st.league.teams.forEach(function (t) { t.roster.forEach(function (q) { all.push(q); }); }); all.sort(function (x, y) { return (y.ovr || 0) - (x.ovr || 0); }); a.og25 = all.slice(0, 25).map(function (q) { return q.id; }); }
    return a.og25;
  }
  function top25Rank(C, p) {
    try { var bk = bioBook(C.st), e = bk && bk.m[p.id]; if (e && e[0] <= 25) return e[0]; var i = og25(C).indexOf(p.id); return i >= 0 ? 26 + i : 0; } catch (e2) { return 0; }
  }
  function persona(C, p) {
    if (!p || !p.id) return null;
    var rank = top25Rank(C, p); if (!rank) return null;
    var bk = bioBook(C.st), v = Math.max(0, (bk.m[p.id] || [0, 0])[1]), h = hash(p.id + ':persona'), tr = p.traits || {};
    return { rank: rank, hob: (hash(p.id + ':hob') + v * 5) % HOBBY_BIO.length, cat: CATCH[h % CATCH.length], sign: (h >>> 5) % 3 === 0 ? SIGNOFF[(h >>> 8) % SIGNOFF.length] : null,
      habit: HABITS[(h >>> 12) % HABITS.length],
      trait: (tr.compassion || 50) >= 62 ? 'kind' : (tr.hustle || 50) >= 62 ? 'hustle' : (tr.composure || 50) >= 62 ? 'calm' : (tr.composure || 50) <= 38 ? 'hot' : null };
  }
  // the same traits his bio talks about (02b-bio.js TRAIT_BIO), on an off day
  var TRAIT_POST = {
    kind: ['Foundation day at the community center. These kids are the best part of my job 💛', 'Back-to-school drive with the {Last} Family Foundation this weekend. Come through, {City}.', 'Free camp next summer. Signups open. Every kid gets shoes.'],
    hustle: ['Extra session after practice. Nobody asked me to. That\'s the point.', 'Dove for a loose ball in a shootaround. Coach told me to relax. Can\'t.'],
    calm: ['Deep breath. Long season. 🧘🏾', 'Meditated on the plane. Heart rate: unbothered.'],
    hot: ['Still thinking about that last loss. Good. Use it.', 'I play with emotion. Not apologizing for it.']
  };
  // his voice on any line: the loud ones shout it, the cryptic ones cut it down, and his sign-off goes on the end
  function inVoice(C, p, text) {
    var P = persona(C, p); if (!P || !text) return text;
    var sty = pStyle(p), tt = teamOf(C.st, p.id);
    if (P.sign && C.R.chance(0.7)) text += ' ' + fill(P.sign, { Last: clean(p.last || sur(p.name)), num: p.number, Abbr: tt ? tt.abbr : '' });
    return sty === 'loud' ? text.toUpperCase() : text;
  }
  function pv(C, p, pools, map) {
    var sty = pStyle(p), pool = pools[sty] && pools[sty].length ? pools[sty] : null;
    if (!pool) return null;
    return line(C, 'p:' + p.id, pool, map || {});
  }
  function pPost(C, p, t, text, o) {
    if (!text || !pReady(C, p)) return null;
    o = o || {};
    var img = o.img || playerPic(C, p.id, text, o.pk);   // v32: his picture, if his words are about something he'd take one of
    text = inVoice(C, p, text);
    var x = post(C, 'p:' + p.id, 'ana', text, { dt: o.dt, at: o.at, k: 'player', rx: o.rx, img: img, ab: ['p:' + p.id].concat(o.ab || []), mag: o.mag || 1, x: t && t.id === C.st.player.teamId ? { mate: p.id } : null });
    // a teammate or two in the replies
    if (x && t && C.R.chance(0.45)) {
      var mates = C.R.shuffle(t.roster.filter(function (q) { return q !== p && hasAcct(q); })).slice(0, C.R.chance(0.35) ? 2 : 1);
      mates.forEach(function (q) { reply(C, x, 'p:' + q.id, C.R.pick(MATE_RX)); });
    }
    if (x) pMark(C, p);
    return x;
  }
  function careerHigh(p, pts) {
    var best = 0;
    (Array.isArray(p.cx) ? p.cx : []).forEach(function (h) { if (h && h.r && h.r[0]) best = Math.max(best, Math.round((h.r[2] || 0) / h.r[0] * 1.9)); });   // no per-game log of past seasons: about twice his best average
    (p.gl || []).slice(1).forEach(function (g) { if (g && g[10] > best) best = g[10]; });
    return pts >= 25 && pts > best;
  }
  // ---- a game night: players around the league react to their own games
  function playerNight(C) {
    var done = {}, n = 0, cap = C.night.po ? 1 : C.R.int(1, 2);
    // the big scorers starPosts already gave a voice tonight
    C.lines.slice(0, 6).forEach(function (l) { if (!l.me && l.L.pts >= 26) done[l.p.id] = 1; });
    C.R.shuffle(C.G.slice()).forEach(function (g) {
      if (n >= cap || !C.R.chance(g.mine ? 0.3 : 0.2)) return;
      var side = C.R.chance(0.6) ? g.W : g.L, won = side === g.W, opp = won ? g.L : g.W;
      var mine = g.lines.filter(function (l) { return !l.me && l.t === side && hasAcct(l.p) && !done[l.p.id] && pReady(C, l.p) && (l.L.min || 0) >= 10; });
      if (!mine.length) return;
      var top = g.lines.filter(function (l) { return l.t === side; }).sort(function (a, b) { return b.L.pts - a.L.pts; })[0];
      var M = { Name: side.name, city: side.city, Opp: opp.name, rec: recStr(C, side.id) }, ws = streakOf(C, side.id), txt = null, who = null, extra = [], rk = null;
      var bad = mine.filter(function (l) { return l.L.fga >= 10 && l.L.fgm / l.L.fga < 0.34; })[0];
      var ch = mine.filter(function (l) { return careerHigh(l.p, l.L.pts); })[0];
      if (ch) { who = ch; rk = 'p_big'; txt = pv(C, ch.p, PV.career, Object.assign({ pts: ch.L.pts }, M)); }
      else if (Math.abs(ws) >= 4 && C.R.chance(0.6)) { who = C.R.pick(mine); rk = ws > 0 ? 'p_streakW' : 'p_streakL'; txt = pv(C, who.p, ws > 0 ? PV.streakW : PV.streakL, Object.assign({ n: Math.abs(ws) }, M)); }
      else if (top && top.p !== (mine[0] && mine[0].p) && top.L.pts >= 22 && C.R.chance(0.5)) {
        who = C.R.pick(mine.filter(function (l) { return l.p !== top.p; }).concat([mine[0]])); if (who && who.p !== top.p) {
          var mn = top.me ? C.st.player.name : callName(C, top.p);
          txt = pv(C, who.p, PV.mate, Object.assign({ Mate: mn, MATE: String(mn).toUpperCase(), mpts: top.L.pts }, M)); extra = [top.me ? 'me' : 'p:' + top.p.id]; rk = 'p_mate';
        }
      }
      else if (bad && !won && C.R.chance(0.6)) { who = bad; rk = 'p_bad'; txt = pv(C, bad.p, PV.bad, Object.assign({ fgm: bad.L.fgm, fga: bad.L.fga }, M)); }
      else { who = mine.sort(function (a, b) { return b.L.pts - a.L.pts; })[0]; rk = won ? 'p_win' : 'p_loss'; txt = pv(C, who.p, won ? PV.win : PV.loss, Object.assign({ pts: who.L.pts }, M)); }
      if (who) {   // the top 25 have their own habits
        var P = persona(C, who.p);
        if (P && P.habit === 'wins' && !won) return;                                    // only posts after a win
        if (P && P.habit === 'quietpo' && C.night.po) return;                          // goes quiet in the playoffs
        if (P && won && who.L.pts >= 20 && C.R.chance(0.6)) { txt = P.cat; rk = who.L.pts >= 28 ? 'p_big' : 'p_win'; }              // his line after a good night
        else if (P && P.habit === 'thanks' && won && C.R.chance(0.6)) { txt = 'Thank you ' + side.city + '. ' + (txt || ''); rk = rk || 'p_win'; }
      }
      if (!who || !txt) return;
      if (pPost(C, who.p, side, txt, { dt: C.R.int(30, 170), ab: extra, mag: who.p.superstar ? 1.5 : 1, pk: who === ch ? 'career' : 'night', rx: rk ? { k: rk, w: side.id, l: opp.id, p: who.p.id } : null })) { done[who.p.id] = 1; n++; }
    });
  }
  // ---- between games: the league's players being themselves
  function leagueChatter(C) {
    var st = C.st, S = C.S, n = 0, cap = C.po ? 1 : C.R.int(1, 2), s = st.season, me = st.player.teamId, used = {};
    var acc = []; st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (hasAcct(p) && pReady(C, p) && (pStyle(p) !== 'quiet' || C.R.chance(0.3))) acc.push({ p: p, t: t }); }); });
    if (!acc.length) return;
    var one = function (f) { if (n >= cap) return; var x = f(); if (x) n++; };
    // two stars meeting on tonight's slate: one calls it out, the other answers
    one(function () {
      var sl = st.slate && st.slate.games; if (!sl || !sl.length || !C.R.chance(0.12)) return null;   // media trained: a public call-out is rare
      var pairs = C.R.shuffle(sl.slice()).map(function (gm) { var a = S.team(st, gm[0]), b = S.team(st, gm[1]); return a && b ? [a, b] : null; }).filter(Boolean);
      for (var i = 0; i < pairs.length; i++) {
        var sa = pairs[i][0].roster.filter(function (p) { return (p.star || p.superstar) && hasAcct(p); })[0], sb = pairs[i][1].roster.filter(function (p) { return (p.star || p.superstar) && hasAcct(p); })[0];
        if (!sa || !sb) continue;
        var call = pStyle(sa) === 'loud' || pStyle(sa) === 'emoji' || pStyle(sa) === 'funny' ? sa : pStyle(sb) === 'loud' ? sb : null; if (!call) continue;
        var other = call === sa ? sb : sa, ac = acct(st, 'p:' + other.id);
        var x = pPost(C, call, call === sa ? pairs[i][0] : pairs[i][1], line(C, 'p:' + call.id + ':call', CALL, { Other: '@' + (ac ? ac.handle : callName(C, other)) }), { ab: ['p:' + other.id], mag: 1.5, rx: { k: 'p_call', p: call.id } });
        if (x) { reply(C, x, 'p:' + other.id, C.R.pick(CALL_BACK)); used[call.id] = used[other.id] = 1; return x; }
      }
      return null;
    });
    // his own season: contract year, rookie year, the long career, the numbers nobody talks about
    var tries = C.R.shuffle(acc.slice()).slice(0, 40);
    for (var i = 0; i < tries.length && n < cap; i++) {
      var x = tries[i], p = x.p, t = x.t, a = avg(C, p), txt = null, rk = null;
      if (used[p.id] || (t.id === me && C.R.chance(0.5))) continue;   // the whole league, not mostly your locker room
      var Pp = persona(C, p);
      if (Pp && Pp.trait && !HAND_POST[p.name] && pStyle(p) !== 'cryptic' && C.R.chance(0.25)) { txt = line(C, 'p:' + p.id + ':tr', TRAIT_POST[Pp.trait], { Last: p.last || sur(p.name), City: t.city }); rk = Pp.trait === 'hustle' || Pp.trait === 'hot' ? 'p_work' : 'p_life'; }   // what his bio says he is
      else if (Pp && (HAND_POST[p.name] || pStyle(p) !== 'cryptic') && C.R.chance(0.55)) { txt = line(C, 'p:' + p.id + ':hob', HAND_POST[p.name] || HOBBY_POST[Pp.hob] || HOBBY_POST[0], {}); rk = HAND_POST[p.name] ? null : 'p_life'; }   // his life off the floor
      else if (p.ct && p.ct.end === s && (p.age || 30) <= 31 && C.R.chance(0.35)) { txt = pv(C, p, PD.cyear, {}); rk = 'p_cyear'; }
      else if ((p.exp || 0) === 0 && C.R.chance(0.3)) { txt = pv(C, p, PD.rookie, {}); rk = 'p_rookie'; }
      else if ((p.exp || 0) >= 12 && C.R.chance(0.35)) { txt = pv(C, p, PD.vet, { yr: (p.exp || 0) + 1 }); rk = 'p_vet'; }
      else if (a && a.g >= 5 && a.pts >= 18 && C.R.chance(0.1)) { txt = pv(C, p, PD.brag, { ppg: f1(a.pts) }); rk = 'p_brag'; }
      else if (st.slate && st.slate.games && C.R.chance(0.35)) {
        var gm = st.slate.games.filter(function (g) { return g[0] === t.id || g[1] === t.id; })[0], o = gm ? S.team(st, gm[0] === t.id ? gm[1] : gm[0]) : null;
        if (o) { txt = pv(C, p, PD.tonight, { Opp: o.name }); rk = { k: 'p_gameday', w: t.id, l: o.id }; }
      }
      if (!txt) continue;
      if (pPost(C, p, t, txt, { mag: p.superstar ? 1.4 : 1, rx: rk })) { n++; used[p.id] = 1; }
    }
  }

  // ------------------------------------------------------------------ v32 DYNAMITE CLIPS (Shine)
  // "Funny moments should be posted by fans on Tweeter, like the rare moments or even when they have to wear the cone,
  // so moments the player completely missed can be seen on their feed and on the meme tab." Every show airs now
  // (dynamite.js writes both around every game), so when one had a cone or a rare moment in it, the fans clip it: a
  // meme page posts it on the Memes tab with a picture of the host, a fan posts it on the feed, and sometimes the
  // host himself answers. The pregame is clipped with the night's posts, the debrief with the next day's. The moments
  // that change the show for good (Duke's name plate) only get clipped once you've seen them, like the show itself.
  var HN = { deac: 'Deacon', tone: 'Big Tone', tripp: 'Tripp', duke: 'Duke' };
  var CLIP = {
    cone: { tv: { ch: 'CONE WATCH · THE BET IS SETTLED', w2: 'W' }, mood: 'mad', meme: ['{H} had to wear the cone on DYNAMITE tonight and did the whole show like nothing was wrong 😭', '{H} reading the highlights in a traffic cone is the best thing on television', 'nobody:\n{H} on DYNAMITE tonight: 🚦'],
      fan: ['{H} in the cone 😭😭 he lost the bet to {W} and they made him wear it the WHOLE show', 'tuned in for the picks, stayed for {H} in the cone. this show is undefeated', 'the way {W} kept looking at {H} in the cone 💀'],
      back: { deac: ['I wore it with dignity. That is more than I can say for the bet.'], tone: ['Unc look good in anything 😂🚦'], tripp: ['the cone is a fashion statement. the statement is "i was right"'], duke: ['My grandbaby saw it. She asked if I was a traffic light.'] }, cap: ['{HU}', 'DRESSED FOR WORK'] },
    rings: { tv: { ch: 'DUKE PRUITT · HALL OF FAMER · 0 RINGS', prop: 'plate', plate: '0 RINGS', w2: 'tone' }, who: 'duke', mood: 'mad', meme: ['Duke finding out the show has been calling him "Zero Rings" on screen for years 💀', 'the exact moment Duke read his own name plate'],
      fan: ['DUKE JUST READ HIS OWN NAME PLATE ON AIR. "ZERO RINGS." TONE EMAILED THE PRODUCERS 😭😭', 'Tone sent the producers one email. it said "Zero." I can\'t breathe'], cap: ['HALL OF FAMER', '0 RINGS'],
      back: { duke: ['I\'m fixin\' to have a conversation with somebody upstairs. That\'s all I\'m gon\' say.'] } },
    ringsFix: { tv: { ch: 'DUKE PRUITT · HALL OF FAMER', prop: 'plate', plate: 'HALL OF FAMER' }, who: 'duke', mood: 'smirk', meme: ['Duke\'s name plate just says "Hall of Famer" now. Tripp says there\'s footage of him in the freight elevator with a pie 💀'],
      fan: ['wait what did duke DO. his name plate is different. tripp said something about a pie 😭'], cap: ['HALL OF FAMER.', 'PERIOD.'] },
    jersey: { tv: { ch: 'DUKE PRUITT · STILL FITS', w2: 'tone' }, who: 'duke', mood: 'smile', meme: ['Duke wore his old jersey over the suit tonight. Two sizes too small. Respect.', 'Duke in the old jersey on DYNAMITE tonight. The buttons on that suit are fighting for their lives'],
      fan: ['duke showed up in his old jersey 😭 it does NOT fit and he does not care', 'DUKE IN THE JERSEY. if they win he\'s sleeping in it I already know'], cap: ['DUKE', 'STILL FITS (IT DOES NOT)'] },
    photo: { tv: { ch: 'FAN SIGHTING', prop: 'pic', w2: 'tone' }, mood: 'shock', meme: ['A fan sent DYNAMITE a "sighting" of {H} and they put it on screen. {H} did not take it well 💀', '{H} seeing the fan photo on DYNAMITE tonight:'],
      fan: ['they put the fan photo of {H} on screen and the whole desk lost it 😭', 'the {H} fan photo on DYNAMITE is going in the hall of fame'], cap: ['{HU}', 'SPOTTED'] },
    doze: { tv: { ch: 'TRIPP: THE DECELERATION DATA, PART 4', prop: 'zzz', w2: 'tripp', mood2: 'open', g2: 'count' }, who: 'tone', mood: 'flat', meme: ['Big Tone fell asleep on live TV while Tripp was explaining stats 😭', 'Tripp: *deceleration data*\nBig Tone: 😴'],
      fan: ['BIG TONE FELL ASLEEP ON AIR 😭😭 Duke woke him up with the buffet', 'tone snoring "put some gravy on it" in his sleep is the funniest thing I\'ve ever seen'], cap: ['BIG TONE', 'ZZZ'],
      back: { tone: ['I was resting my eyes. Tripp was resting his brain. Different things.'] } },
    fight: { tv: { ch: 'DEACON VS TRIPP · STILL GOING', g: 'point', w2: 'tripp', mood2: 'smirk' }, who: 'deac', mood: 'mad', meme: ['Deacon and Tripp argued for so long tonight they skipped a commercial break', 'Deacon vs Tripp tonight went longer than the actual game'],
      fan: ['deacon and tripp were screaming at each other for like 10 minutes and duke just asked for popcorn 😭', '"NOT NOW, TONE" might be the greatest sentence ever said on television'], cap: ['DEACON', 'NOT NOW, TONE'] },
    'odd-doors': { tv: { ch: 'TRIPP LANGLEY · DOES NOT USE DOORS', w2: 'deac', mood2: 'flat' }, who: 'tripp', mood: 'smirk', meme: ['Tripp announced on live TV that he has stopped using doors. Nobody asked a follow-up.'], fan: ['tripp doesn\'t use doors anymore?? HOW DID HE GET INTO THE STUDIO'], cap: ['TRIPP', 'NO DOORS'] },
    'odd-podcast': { tv: { ch: 'TRIPP\'S PODCAST · EPISODE 1 (4 HRS)', w2: 'duke', mood2: 'smile' }, who: 'tripp', mood: 'smirk', meme: ['Tripp has a podcast where he reads box scores backwards. Episode one is four hours. Duke listened to all of it.'], fan: ['duke listened to tripp\'s backwards box score podcast. all four hours. we need to protect duke'], cap: ['TRIPP', 'NOW A PODCASTER'] },
    'odd-clock': { tv: { ch: 'TRIPP: "I DON\'T BELIEVE IN THE SHOT CLOCK"', prop: 'clock', w2: 'deac', mood2: 'mad' }, who: 'tripp', mood: 'flat', meme: ['Tripp said on DYNAMITE he doesn\'t believe in the shot clock. Deacon pointed at the shot clock.'], fan: ['"I don\'t believe in the shot clock" - Tripp Langley, a professional basketball analyst'], cap: ['TRIPP', 'SHOT CLOCK DENIER'] },
    'odd-board': { tv: { ch: 'TRIPP\'S PLAY OF THE NIGHT', prop: 'duck' }, who: 'tripp', mood: 'open', meme: ['Tripp diagrammed the big game on DYNAMITE and it was a duck. It was just a duck.'], fan: ['tripp\'s chalkboard was a DUCK 😭 the producers put it on screen anyway'], cap: ['TRIPP', 'THE DUCK PLAY'] },
    'odd-mom': { tv: { ch: 'ON THE LINE: TRIPP\'S MOM (11-2 ON PICKS)', prop: 'mom' }, who: 'tripp', mood: 'shock', meme: ['Tripp\'s mom called him on live TV and out-picked the whole desk'], fan: ['tripp\'s mom calling in on air is the best thing that\'s happened to DYNAMITE. give her a chair'], cap: ['TRIPP\'S MOM', 'BETTER PICKS'] },
    'odd-fork': { tv: { ch: 'TRIPP LANGLEY · CEREAL, WITH A FORK', w2: 'tone', mood2: 'shock' }, who: 'tripp', mood: 'flat', meme: ['Tripp eats cereal with a fork now. He said it on TV. On purpose.'], fan: ['tripp eats his cereal with a FORK and Tone looked like he saw a ghost'], cap: ['TRIPP', 'FORK GUY'] },
    'odd-horoscope': { tv: { ch: 'TRIPP VS BIG TONE · PER HIS HOROSCOPE', w2: 'tone', mood2: 'laugh' }, who: 'tripp', mood: 'smirk', meme: ['Tripp\'s horoscope told him he\'d face a tall opponent so he challenged Big Tone on air'], fan: ['tripp squaring up with tone because of his HOROSCOPE 😭'], cap: ['TRIPP', 'READY (HE IS NOT)'] },
    'odd-ball': { tv: { ch: 'TRIPP LANGLEY · HAS NEVER HELD A BASKETBALL', w2: 'duke', mood2: 'shock' }, who: 'tripp', mood: 'flat', meme: ['Tripp just admitted on DYNAMITE he has never held a basketball'], fan: ['"I have never actually held a basketball" - the man picking our games every night'], cap: ['TRIPP', 'NEVER HELD ONE'] },
    'odd-ft': { tv: { ch: 'TRIPP\'S MVP: THE FREE THROW', w2: 'deac', mood2: 'frown' }, who: 'tripp', mood: 'smirk', meme: ['Tripp\'s MVP pick is "the free throw." He made a case. It was a strong case.'], fan: ['tripp\'s MVP is the FREE THROW and honestly he cooked'], cap: ['TRIPP\'S MVP', 'THE FREE THROW'] },
    'desk-prompter': { tv: { ch: 'DEACON: INSERT SOMETHING ANGRY HERE', g: 'read' }, who: 'deac', mood: 'shock', meme: ['The DYNAMITE teleprompter said "Deacon: insert something angry here" and he read it out loud'], fan: ['the teleprompter EXPOSED deacon 😭 "insert something angry here"'], cap: ['DEACON', 'INSERT ANGER HERE'] },
    'desk-ringtone': { tv: { ch: 'BIG TONE\'S PHONE · RINGTONE: HIMSELF', prop: 'phone', w2: 'duke', mood2: 'laugh' }, who: 'tone', mood: 'open', meme: ['Big Tone\'s phone went off on live TV and his ringtone is his own dunk call'], fan: ['tone\'s ringtone is HIS OWN DUNK 😭 the confidence'], cap: ['BIG TONE', 'RINGTONE: HIMSELF'] },
    'desk-lincoln': { tv: { ch: '"BALL DON\'T LIE" · ABRAHAM LINCOLN (PER DUKE)', w2: 'tripp', mood2: 'shock' }, who: 'duke', mood: 'open', meme: ['Duke said Abraham Lincoln invented "ball don\'t lie" and nobody corrected him'], fan: ['"like the great Abraham Lincoln once said: ball don\'t lie" - Duke Pruitt 😭'], cap: ['DUKE', 'HISTORIAN'] },
    'desk-hotmic': { tv: { ch: 'DUKE PRUITT · MIC WAS ON', w2: 'tripp', mood2: 'frown' }, who: 'duke', mood: 'open', meme: ['Duke on a hot mic during the break: "I don\'t trust no man with two first names" 💀 Tripp Langley was right there'], fan: ['duke\'s hot mic about tripp having two first names 😭😭 they cut to commercial so fast'], cap: ['DUKE', 'MIC WAS ON'] },
    'desk-sandwich': { tv: { ch: 'WHERE IS DUKE\'S SANDWICH', prop: 'sandwich', w2: 'tone', mood2: 'smirk' }, who: 'duke', mood: 'shock', meme: ['Somebody ate Duke\'s sandwich on live TV. It was Tone. Everybody knew it was Tone.'], fan: ['duke looking for his sandwich while tone is RIGHT THERE chewing 😭'], cap: ['DUKE', 'WHERE MY SANDWICH'] }
  };
  var CLIP_FANS = ['f:party', 'f:ruth', 'f:opt', 'gary', 'linda', 'dan', 'sharon'];
  function dynClips(C, slot) {
    var st = C.st, m = st.dyn, e = m && m[slot]; if (!e || !e.ep) return;
    var ep = e.ep, key = e.key, done = C.w.arc.dclip = C.w.arc.dclip || {};
    if (done[slot] === key) return;
    if (slot === 'epPre' && (!C.night || key !== C.night.key)) return;   // the pregame of the night just played
    if (slot === 'epPost' && (!m.post || m.post.key !== key)) return;    // the debrief of the last game
    done[slot] = key;
    var seen = m.seen && m.seen[ep.kind] === key, list = [];
    if (ep.cone) list.push({ id: 'cone', who: ep.cone });
    (ep.eggs || []).forEach(function (id) {
      if ((id === 'rings' || id === 'ringsFix') && !seen) return;   // changes the show for good: only once you've seen it
      var base = id.indexOf('photo-') === 0 ? 'photo' : id;
      if (CLIP[base]) list.push({ id: base, who: base === 'photo' ? id.slice(6) : CLIP[base].who });
    });
    var at0 = slot === 'epPre' ? gameTime(C.season || st.season, C.night.week, st) - 40 : null, dd = 0;
    var jer = ep.jersey && ep.jersey.duke ? ep.jersey.duke : null;
    // the cone comes round often: not every one gets clipped (the first of the season always does)
    if (list.length && list[0].id === 'cone') { var cs = C.w.arc.dcone = C.w.arc.dcone || {}; if (cs.s === st.season && !C.R.chance(0.5)) list.shift(); else cs.s = st.season; }
    list.slice(0, 2).forEach(function (x) {
      var K = CLIP[x.id], who = x.who || 'duke', cn = (m.pre && m.pre.coneOn) || m.cone, W = cn && cn.by && cn.who === who ? cn.by : null;
      var M = { H: HN[who] || 'Duke', HU: (HN[who] || 'Duke').toUpperCase(), W: W ? HN[W] : 'the desk' };
      var o = function (d, y) { y = y || {}; if (at0 != null) y.at = at0 + d + dd; else y.dt = d + dd; return y; };
      var g = x.id === 'cone' ? ['#ConeWatch', '#DYNAMITE'] : ['#DYNAMITE'];
      // the picture: a phone pointed at the TV while it happened
      var tv = function (cap) {
        var v = K.tv || {}, w2 = v.w2 === 'W' ? (W || null) : v.w2;
        if (w2 === who) w2 = null;
        return pic(C, 'tv', null, { w: who, mood: K.mood, cone: x.id === 'cone' || (ep.cone === who) ? 1 : 0, jersey: x.id === 'jersey' || (who === 'duke' && jer) ? jer : null, g: v.g || null,
          w2: w2 || null, mood2: v.mood2 || null, g2: v.g2 || null, prop: v.prop || null, plate: v.plate || null, ch: cap ? null : fill(v.ch || '', M), t1: cap ? fill(K.cap[0], M) : null, t2: cap ? fill(K.cap[1], M) : null });
      };
      var mp = post(C, C.R.pick(['memes', 'bench', 'brick']), 'meme', line(C, 'clip:' + x.id, K.meme, M),
        o(C.R.int(8, 40), { k: 'meme', img: tv(true), g: g, mag: 1.6 }));
      if (mp) { reply(C, mp, 'f:' + C.R.pick(['party', 'opt', 'ruth']), C.R.pick(LAUGH)); if (C.R.chance(0.5)) reply(C, mp, C.R.pick(['gary', 'linda', 'dan', 'sharon']), C.R.pick(LAUGH)); }
      if (C.R.chance(0.7)) {
        var fp = post(C, C.R.pick(CLIP_FANS), 'ana', line(C, 'clipfan:' + x.id, K.fan, M), o(C.R.int(15, 60), { k: 'fan', rx: 'show', img: tv(false), g: g, mag: 1.3 }));
        if (fp && K.back && K.back[who] && C.R.chance(0.45)) reply(C, fp, who, C.R.pick(K.back[who]));
      }
      dd += 30;
    });
  }

  // ------------------------------------------------------------------ v32 PICTURES (Shine)
  // "A good amount of generated tweets would make more sense with images." This decides what a post's picture shows
  // (tweeterui.js draws it from the game's own sprites): a player's off day when his words are about it (his ramen,
  // his telescope, his dog), a locker room selfie or a shot from the game after a big night, the view from the seats,
  // a new shoe, a brand's poster, a billboard downtown, and a phone photo of the TV when DYNAMITE does something funny.
  // what the words are about -> which picture (the first match wins: the specific ones first)
  var SCN_KEY = [['ramen', /ramen|🍜/i], ['coffee', /coffee|espresso|latte|☕|\btea\b/i], ['chess', /chess|♟/i], ['stars', /telescope|🔭|sky tonight|clear sky|space/i], ['wood', /woodshop|walnut|bookshelf|🪵/i],
    ['shoes', /sneaker|new pairs|pickups|copped a pair|colorway|👟/i], ['pie', /\bpie\b/i], ['food', /meatball|sauce|jollof|scampi|meal prep|ribs|grill|chef/i], ['plate', /pancake|dinner|breakfast/i],
    ['vinyl', /vinyl|record store|turntable|jazz record/i], ['music', /guitar|🎸|made a beat|🎹|studio after/i], ['book', /book \d|book club|📚|sudoku|poetry|wrote something|thank-you notes/i], ['plants', /plants|🪴/i],
    ['dog', /\bdog\b|🐕/i], ['cat', /\bcat\b|🐈/i], ['lake', /lake|caught nothing|biggest catch|🎣/i], ['golf', /golf|⛳/i], ['bowl', /bowl(ed|ing)|🎳/i], ['car', /old car|car show|🏎/i],
    ['plane', /flight lesson|flight hours/i], ['city', /camera|📷|photo dump|morning light/i], ['trail', /hiked|trail|🥾/i], ['bird', /hawk|bird count/i], ['paint', /painted|painting|🎨/i], ['puzzle', /puzzle|🧩/i],
    ['icecream', /ice cream|🍦/i], ['watch', /new watch|⌚/i], ['game', /ranked up|online|🎮/i], ['fit', /fit check|my coat|tunnel walk/i], ['kids', /community center|free camp|back-to-school|foundation/i],
    ['gym', /\bgym\b|shooting session|free throws|after practice|extra session|shootaround|nets still moving/i]];
  function scnFor(t) { for (var i = 0; i < SCN_KEY.length; i++) if (SCN_KEY[i][1].test(t || '')) return SCN_KEY[i][0]; return null; }
  function pic(C, m, pid, o) {
    var x = pid ? memeImg(C, m, pid, o || {}) : (function () { var y = { m: m }; for (var k in (o || {})) y[k] = o[k]; return y; })();
    x.sd = C.R.int(1, 997);
    return x;
  }
  // a player's own post: his off day if the words are about it, otherwise now and then a selfie or a shot from the game
  function playerPic(C, pid, text, kind) {
    var s = scnFor(text);
    if (s && C.R.chance(0.75)) return pic(C, 'snap', pid, { s: s });
    if (kind === 'career' && C.R.chance(0.6)) return pic(C, 'court', pid, { pose: C.R.pick(['dunk', 'shoot', 'celebrate']) });
    if (kind === 'night' && C.R.chance(0.2)) return C.R.chance(0.6) ? pic(C, 'locker', pid, { pose: C.R.pick(['celebrate', 'idle']) }) : pic(C, 'court', pid, { pose: C.R.pick(['dunk', 'shoot']) });
    return null;
  }
  var SHOE_TAG = { swish: 'BE SEEN', vest: 'WEAR THE WORK', boxis: 'SINCE 1964' };
  // v52 (Shine): the pictures show the brands' real shoes (kicks.js): kb = whose shoe it is, kc = the colorway. A signature
  // shoe is his own colorway on his brand's shoe (who = the player, tm = his team); otherwise the brand's own shoe.
  function kickFor(B, who, tm) { var KX = typeof window !== 'undefined' && window.HR && window.HR.Kicks; if (!KX || !KX.shoeFor || !B) return {}; try { var k = KX.shoeFor(B.id, who || null, tm || null); return { kb: k.base, kc: k.cfg || null }; } catch (e) { return {}; } }
  function brandAd(C, B, pid) { return B ? pic(C, 'ad', pid, Object.assign({ c1: B.c1, c2: B.c2, c3: B.c3, bn: B.name, tag: SHOE_TAG[B.id] || '' }, kickFor(B))) : null; }
  function shoePic(C, B, name, who, tm) { return B ? pic(C, 'shoe', null, Object.assign({ c1: B.c1, c2: B.c2, c3: B.c3, bn: B.name, n: name || '' }, kickFor(B, name ? who : null, tm))) : null; }
  function billPic(C, co, pid) { return co ? pic(C, 'bill', pid, { co: co.name, c1: co.c1 || '#c8302a', c2: co.c2 || '#ffffff', tag: String(co.product || '').split(/[:,]/)[0] }) : null; }

  // ------------------------------------------------------------------ v32 EVERY TEAM HAS A SOCIAL TEAM (Shine)
  // "The player's team tweets a lot and other teams should be tweeting the same amount." Every team's account now posts
  // what yours does: game day before every game, the final after it (with its own top scorer), its All-Stars, clinching
  // a playoff spot, and the end of its season. Each account has its own voice (hype, classy, plain or online).
  // These routine posts are marked `tm: 1`: they are on the team's profile, in searches and in Following, but Home and
  // League News only show them for teams you follow (thirty team accounts would bury everything else). The save keeps
  // the last TEAM_KEEP of them per team, apart from the main feed's 320.
  var TEAM_KEEP = 14;
  var TSTY = ['hype', 'classy', 'plain', 'online'];
  function tSty(t) { return TSTY[hash(t.id + ':voice') % TSTY.length]; }
  var TPOOL = {
    gdHome: {
      hype: ['GAME DAY. {opp} in town. {time}. LET\'S GO. {tag} 🔥', 'IT\'S GAME DAY IN {CITY}. {Name} vs. {opp}, {time}. BE LOUD. {tag}', 'Home. Lights. {opp}. {time}. {tag} 🚨'],
      classy: ['Tonight at home: {Name} vs. {opp}. Tip-off at {time}. {tag}', 'We welcome the {opp} to {city} tonight. {time} tip. {tag}', 'Game night in {city}. {opp} at {time}. {tag}'],
      plain: ['GAME DAY. {opp} in town, {time}. {tag}', 'Home tonight. {Name} vs. {opp}, {time}. {tag}', 'Home vs. the {opp}, {time}. {rec} and counting. {tag}'],
      online: ['{opp} in our building tonight. we\'ll leave the lights on for them 💡 {time} {tag}', 'game day. vibes: immaculate. opponent: {opp}. {time} {tag}', 'reminder that we play the {opp} tonight and we are very excited about it 😌 {tag}']
    },
    gdAway: {
      hype: ['GAME DAY ✈️ {Name} AT {OPP}. {time}. {tag}', 'ROAD WARRIORS. {city} tonight. {time}. {tag} 😤', 'On the road. Doesn\'t matter. {opp}, {time}. {tag}'],
      classy: ['Tonight: {Name} at {opp}. Tip-off at {time}. {tag}', 'On the road in {city}. {time} tip against the {opp}. {tag}', 'Away game tonight in {city}. {time}. {tag}'],
      plain: ['On the road in {city} tonight. {time} tip. {tag}', 'GAME DAY ✈️ {Name} at {opp}. {time}. {tag}', 'Road trip continues: {opp}, {time}. {tag}'],
      online: ['packed our bags. {city}, we\'re here. {time} {tag}', 'road game vs the {opp}. we brought snacks. {time} {tag} ✈️', 'pov: you\'re the {opp} and we\'re in your building tonight 👀 {tag}']
    },
    gdPo: {
      hype: ['{lab}. {Name} vs. {opp}. LET\'S GO. {tag} 🚨', '{lab} GAME DAY. EVERYTHING ON IT. {tag}'],
      classy: ['{lab}. {Name} vs. {opp} tonight. {tag}'],
      plain: ['{lab}. {Name} vs. {opp}. {tag} 🚨'],
      online: ['{lab}. no pressure. (all of the pressure) {tag}']
    },
    win: {
      hype: ['FINAL. {NAME} WIN {ws}-{ls}! {tag}', 'BALL GAME. {ws}-{ls} OVER THE {OPP}. {tag} 💪', 'W!!! {top} WITH {tp}. {tag} 🔥', '{top} TOOK OVER. {tp} PTS. {ws}-{ls} WIN. {tag}'],
      classy: ['Final: {Name} {ws}, {opp} {ls}. {top} led the way with {tp}. {tag}', 'A {ws}-{ls} win over the {opp}. {rec} on the season. {tag}', 'Victory in {city}. {ws}-{ls}. {tag}'],
      plain: ['FINAL. {Name} win {ws}-{ls}. {tag}', 'Ball game. {ws}-{ls} over the {opp}. {tag}', 'W. 🧹 {top} with {tp}. {tag}', 'That\'s a dub! {ws}-{ls}. {rec} on the season. {tag}'],
      online: ['we won {ws}-{ls} and we\'re going to be insufferable about it {tag}', '{top} said "{tp} points please" and the {opp} said "ok" {tag}', 'final score: us {ws}, {opp} {ls}. no further questions {tag} 😌']
    },
    loss: {
      hype: ['Not tonight. {ls}-{ws}. We come back STRONGER. {tag}', 'L. We\'ll be back. {top} with {tp}. {tag}'],
      classy: ['Final: {opp} {ws}, {Name} {ls}. {top} scored {tp}. We go again. {tag}', 'A {ls}-{ws} loss tonight. On to the next one. {tag}'],
      plain: ['Final from {city}. We go again next game.', 'Not our night. Final: {ls}-{ws}. {top} led the way with {tp}.', 'Final: {ls}-{ws}. On to the next one. {tag}', 'Tough one. {top} with {tp}. We\'ll be back.'],
      online: ['we lost {ls}-{ws}. logging off for the night 🫠', 'we don\'t want to talk about it. {top} had {tp} though', 'final score: let\'s not. {tag}']
    },
    allstar: ['{P} IS AN ALL-STAR! ⭐⭐⭐ {tag}', 'Congratulations to {P} on being named an All-Star! ⭐ {tag}', 'All-Star {P}. Has a nice ring to it. ⭐ {tag}'],
    clinch: ['WE\'RE IN. 🏆 The {Name} clinch the #{n} seed. {tag}', 'Playoff bound. #{n} seed. {tag} 🏆', 'Postseason basketball is coming to {city}. #{n} seed. {tag}'],
    over: ['Thank you for an incredible season, {city}. We\'ll be back. 💙', 'Our season comes to an end. Thank you, {city}, for every minute of it. {tag}', 'That\'s the season. Thank you, {city}. See you next year. {tag}']
  };
  function tPost(C, t, text, o) { o = o || {}; o.k = o.k || 'team'; o.tm = 1; o.ab = o.ab || ['t:' + t.id]; return post(C, 't:' + t.id, 'news', text, o); }
  function tMap(C, t, o) {
    var m = { Name: t.name, NAME: t.name.toUpperCase(), city: t.city, CITY: t.city.toUpperCase(), tag: teamTag(t), rec: recStr(C, t.id), time: '7:30 PM' };
    for (var k in o || {}) m[k] = o[k];
    if (m.opp) m.OPP = String(m.opp).toUpperCase();
    return m;
  }
  // before tip-off: game day for every team on tonight's slate (yours posts in gameDay; your opponent here)
  function teamDay(C, g) {
    var st = C.st, me = st.player.teamId, list = [];
    if (g && g.opp) list.push([g.opp, teamT(C, me), !g.home]);
    ((st.slate && st.slate.games) || []).filter(function (x) { return !x[3] && !x[5]; }).forEach(function (x) {   // v46: not the off day's
      var a = teamT(C, x[0]), b = teamT(C, x[1]); if (!a || !b) return;
      list.push([a, b, !!x[2]], [b, a, !x[2]]);
    });
    var lab = C.po ? poLab(st) : '';
    list.forEach(function (x) {
      var t = x[0], o = x[1], home = x[2]; if (!t || !o || t.id === me) return;
      var pool = TPOOL[C.po ? 'gdPo' : home ? 'gdHome' : 'gdAway'][tSty(t)];
      tPost(C, t, line(C, 't:' + t.id + ':gd', pool, tMap(C, t, { opp: o.name, city: (home ? t : o).city, CITY: (home ? t : o).city.toUpperCase(), lab: lab })), { at: C.gameAt - C.R.int(200, 470), rx: { k: 'gameday', w: t.id, l: o.id, g: [home ? 'home' : 'away'] } });
    });
  }
  // after the games: every team's final, with its own top scorer
  function teamNight(C) {
    var me = C.st.player.teamId;
    C.G.forEach(function (g) {
      [g.a, g.b].forEach(function (t) {
        if (!t || t.id === me) return;
        var won = g.W === t, o = won ? g.L : g.W, best = null;
        g.lines.forEach(function (l) { if (l.t === t && (!best || l.L.pts > best.L.pts)) best = l; });
        var top = best ? (best.me ? C.st.player.name : best.p.name) : t.name;
        var M = tMap(C, t, { opp: o.name, ws: g.ws, ls: g.ls, top: top, tp: best ? best.L.pts : 0, city: (g.home === false && g.mine ? g.b : g.a).city });
        var x = tPost(C, t, line(C, 't:' + t.id, (won ? TPOOL.win : TPOOL.loss)[tSty(t)], M), { dt: C.R.int(4, 30), ab: ['t:' + t.id].concat(best && !best.me ? ['p:' + best.p.id] : best && best.me ? ['me'] : []), mag: won ? 1.1 : 0.6, rx: { k: won ? 'teamwin' : 'teamloss', w: t.id, l: o.id, p: best ? (best.me ? 'me' : best.p.id) : null } });
        if (x && won && best && !best.me && best.L.pts >= 30 && C.R.chance(0.5)) x.img = pic(C, 'court', best.p.id, { pose: C.R.pick(['dunk', 'shoot', 'celebrate']) });
      });
    });
  }
  // the season's moments, for every team
  function teamAllStars(C, picks) {
    var me = C.st.player.teamId;
    picks.forEach(function (x, i) {
      if (x.me || !x.p || !x.t) return;
      var M = tMap(C, x.t, { P: x.name });
      var o = { dt: 210 + i, ab: ['t:' + x.t.id, 'p:' + x.p.id], g: ['#AllStar'], rx: 't_allstar' };
      if (x.t.id === me) post(C, 't:' + me, 'news', line(C, 't:' + me + ':as', TPOOL.allstar, M), Object.assign(o, { k: 'team' }));   // your teammates: in your feed
      else tPost(C, x.t, line(C, 't:' + x.t.id + ':as', TPOOL.allstar, M), o);
    });
  }
  function teamClinch(C, seeds) {
    var me = C.st.player.teamId;
    (seeds || []).forEach(function (x, i) { var id = Array.isArray(x) ? x[0] : x, n = Array.isArray(x) ? x[1] : i + 1, t = teamT(C, id); if (t && t.id !== me) tPost(C, t, line(C, 't:' + t.id + ':po', TPOOL.clinch, tMap(C, t, { n: n })), { dt: 236 + i, g: ['#Playoffs'], rx: 'clinch' }); });
  }
  function teamOver(C, champ) {
    var me = C.st.player.teamId;
    C.st.league.teams.forEach(function (t, i) { if (t.id !== me && (!champ || t.id !== champ.id)) tPost(C, t, line(C, 't:' + t.id + ':end', TPOOL.over, tMap(C, t)), { dt: 262 + i, rx: 'seasonover' }); });
  }

  // ------------------------------------------------------------------ Lock City Larry: one lock a night, receipts posted
  function larryLock(C) {
    var sl = null; try { sl = C.S.weekSlate(C.st); } catch (e) { sl = null; }
    var games = ((sl && sl.games) || []).map(function (g) { var p = 0.5; try { p = C.S.simOdds(C.st, g[0], g[1], !!g[2], C.st.phase === 'playoffs'); } catch (e) { p = 0.5; } return { a: g[0], b: g[1], p: p }; });
    if (!games.length || !C.R.chance(0.6)) return;
    var g = games.sort(function (x, y) { return Math.abs(y.p - 0.5) - Math.abs(x.p - 0.5); })[C.R.int(0, Math.min(2, games.length - 1))];
    var fav = g.p >= 0.5 ? g.a : g.b, dog = fav === g.a ? g.b : g.a, F = teamT(C, fav), D = teamT(C, dog), a = C.w.arc.larry = C.w.arc.larry || { w: 0, l: 0 };
    if (C.R.chance(0.18)) { var t = fav; fav = dog; dog = t; F = teamT(C, fav); D = teamT(C, dog); }   // a "value play"
    a.open = { key: C.key.replace(/^pre:/, ''), pick: fav, vs: dog };
    post(C, 'larry', 'ana', line(C, 'larry', ['🔒 LOCK OF THE NIGHT: {F} over {D}. Hammer it. ({w}-{l} on the season)', '🔒 Tonight\'s lock: {F}. I\'ve never been more sure of anything. Except the last one. ({w}-{l})',
      '🔒 {F} over the {D}. Not a pick. A lifestyle. {w}-{l} on the year.'], { F: F.name, D: D.name, w: a.w, l: a.l }), { rx: { k: 'lock', w: fav, l: dog }, at: C.gameAt - C.R.int(120, 300), k: 'take', ab: ['t:' + fav], g: ['#LockOfTheNight'] });
  }
  function larrySettle(C) {
    var a = C.w.arc.larry; if (!a || !a.open || a.open.key !== C.night.key) return;
    var pk = a.open.pick, g = C.G.filter(function (x) { return x.a.id === pk || x.b.id === pk; })[0]; a.open = null;
    if (!g) return;
    var won = g.W.id === pk;
    if (won) a.w++; else a.l++;
    post(C, 'larry', 'ana', line(C, 'larry', won ? ['Lock hit ✅ {w}-{l} on the season. Bow.', '✅ CASHED. {w}-{l}. The lock is undefeated in spirit.', '✅ {P} came through. {w}-{l}. Never doubted them (I doubted them a little).'] : ['Lock lost. Refs. {w}-{l}.', '❌ That one\'s on the {P}. I did my part. {w}-{l}.', 'Lost the lock. I\'m taking a break. Back tomorrow. {w}-{l}.'],
      { w: a.w, l: a.l, P: teamT(C, pk).name }), { rx: won ? 'lockhit' : 'lockmiss', dt: 30, k: 'take', g: ['#LockOfTheNight'] });
  }

  // ------------------------------------------------------------------ your rivalries: built from your real head-to-heads
  function rivalryNight(C) {
    var my = C.my; if (!my || my.sat || !my.L) return;
    var opp = my.bT; if (!opp || opp.me || !(opp.p.superstar || opp.p.star || opp.L.pts >= 24)) return;
    var r = C.w.riv[opp.p.id] = C.w.riv[opp.p.id] || { n: 0, mp: 0, hp: 0, w: 0, l: 0, po: 0, on: 0, nm: opp.p.name };
    r.n++; r.mp += my.L.pts; r.hp += opp.L.pts; if (my.win) r.w++; else r.l++; if (C.night.po) r.po++; r.tid = opp.t.id; r.nm = opp.p.name; r.last = C.night.key;
    var P = C.st.player, M = { me: P.name, P: sur(P.name), h: opp.p.name, H: opp.p.last || sur(opp.p.name), mp: my.L.pts, hp: opp.L.pts, w: r.w, l: r.l, n: r.n, ma: f1(r.mp / r.n), ha: f1(r.hp / r.n) };
    var hot = r.n >= 2 && r.mp / r.n >= 18 && r.hp / r.n >= 20, elim = C.night.po && !my.win && (!C.night.ser || C.night.ser.out);   // v64: knocked out, not just a loss in a series
    if (!r.on && (hot || elim || r.heat >= 2)) {
      r.on = 1;
      var tag = '#' + clean(sur(P.name)) + 'vs' + clean(opp.p.last || sur(opp.p.name));
      r.tag = tag;
      post(C, 'htv', 'news', line(C, 'htv', ['A rivalry is born? {me} and {h} have met {n} times. {me}: {ma} PPG. {h}: {ha} PPG. Series: {w}-{l}. {tag}', '{me} vs. {h} is becoming must-see TV. {n} meetings, {w}-{l}, and neither one backs down. {tag}'], Object.assign(M, { tag: tag })),
        { rx: 'rivalry', dt: 90, k: 'final', ab: ['me', 'p:' + opp.p.id], g: [tag], mag: 1.6 });
      post(C, 'deac', 'ana', line(C, 'deac', ['Every time {me} sees {h}, something happens. {ma} a night for {P} in those games, {ha} for {H}. That\'s a rivalry. Treat it like one.', 'I want {me} and {h} on my television four times a year. {w}-{l} in their games. This is the matchup now.'], M),
        { rx: 'rivalry', dt: 120, k: 'take', ab: ['me', 'p:' + opp.p.id], g: [tag] });
      if (hasAcct(opp.p) && C.R.chance(0.6)) post(C, 'p:' + opp.p.id, 'ana', line(C, 'p:' + opp.p.id, my.win ? ['see you next time.', 'good game young fella. next one\'s mine.', '👀'] : ['he knows.', 'respect to the young fella. but he knows.', '🤫'], M), { rx: 'p_rival', dt: 150, k: 'player', ab: ['me', 'p:' + opp.p.id], g: [tag] });
      return;
    }
    if (r.on && C.R.chance(0.8)) {
      post(C, 'wire', 'news', fill('{me} vs. {h}, meeting #{n}: {mp} for {P}, {hp} for {H}. {winner} take it. Series: {w}-{l} {me2}. {tag}', Object.assign(M, { winner: my.win ? 'The ' + my.g.a.name : 'The ' + my.g.b.name, me2: '(' + sur(P.name) + ')', tag: r.tag || '' })),
        { rx: 'rivalry', dt: 100, k: 'final', ab: ['me', 'p:' + opp.p.id], g: [r.tag || 'me'], mag: 1.3 });
      if (C.R.chance(0.5)) post(C, my.mp >= 0 && my.L.pts >= opp.L.pts ? 'f:mestan' : 'f:hater', 'ana', line(C, 'rivf' + (my.L.pts >= opp.L.pts ? 1 : 0), my.L.pts >= opp.L.pts ? ['{P} OWNS {H}. {mp} to {hp}. Next question.', '{H} fans real quiet after {P} gave him {mp} 🤫']
        : ['{H} had {hp}, {P} had {mp}. That\'s the rivalry? That\'s a mentorship.', 'Imagine calling it a rivalry when {H} keeps winning it.'], M), { rx: my.L.pts >= opp.L.pts ? 'me_up' : 'me_down', dt: 130, k: 'fan', ab: ['me', 'p:' + opp.p.id], g: [r.tag || 'me'] });
    }
  }

  // ------------------------------------------------------------------ the season turning: All-Stars, awards, playoffs, a champion
  function seasonTurns(C) {
    var st = C.st, w = C.w, s = C.season, P = st.player, Y = yearOf(s) + '-' + String(yearOf(s) + 1).slice(2);
    var AS = st.league.allStars;
    if (AS && AS.season === s && !w.done['as:' + s]) {
      w.done['as:' + s] = 1;
      var picks = AS.ids.map(function (id) { return id === 'me' ? { me: 1, name: P.name, t: C.S.myTeam(st) } : (function (p) { return p ? { p: p, name: p.name, t: teamOf(st, p.id) } : null; })(findP(C, id)); }).filter(Boolean);
      var names = picks.slice(0, 8).map(function (x) { return x.name; }).join(', ');
      post(C, 'league', 'news', fill('⭐ Your {Y} Hardwood League All-Stars: {names} and {n} more. Congratulations to all {all} selections.', { Y: Y, names: names, n: Math.max(0, picks.length - 8), all: picks.length }),
        { dt: 200, k: 'official', g: ['#AllStar'], mag: 1.8 });
      try { teamAllStars(C, picks); } catch (e) { warn(e); }   // v32: every team congratulates its own
      if (AS.ids.indexOf('me') >= 0) {
        var asN = ((C.S.myHonors(st) || {}).asAll) || 1;
        post(C, 'league', 'news', fill('{me} of the {T} has been named an All-Star{nth}. ⭐', { me: P.name, T: C.S.myTeam(st).name, nth: asN > 1 ? ' for the ' + ord(asN) + ' time' : ' for the first time' }), { dt: 205, k: 'official', ab: ['me'], g: ['me', '#AllStar'], aw: { a: 'ALL-STAR', pid: 'me', n: P.name, tid: P.teamId }, mag: 1.6 });
        post(C, 't:' + P.teamId, 'news', fill('{me} is an ALL-STAR! ⭐⭐⭐ {tag}', { me: P.name.toUpperCase(), tag: teamTag(C.S.myTeam(st)) }), { rx: 't_allstar', dt: 210, k: 'team', ab: ['me'], g: ['#AllStar'] });
      }
      // the snub: the best scorer left off (real numbers)
      var lead = []; try { lead = C.S.statLeaders(st, 'pts', 30) || []; } catch (e) { lead = []; }
      var snub = lead.filter(function (x) { return AS.ids.indexOf(x.isMe ? 'me' : x.id) < 0; })[0];
      if (snub) post(C, 'eli', 'ana', fill('Biggest All-Star snub: {n} at {v} points per game. {k} players averaging fewer made it. The committee should have to show its work. 📊', { n: snub.name, v: f1(snub.val), k: Math.max(1, lead.filter(function (x) { return x.val < snub.val && AS.ids.indexOf(x.isMe ? 'me' : x.id) >= 0; }).length) }),
        { dt: 260, k: 'take', ab: [snub.isMe ? 'me' : 'p:' + snub.id], g: ['#AllStar'], mag: 1.3 });
      var nem = bias(C).nemesis;
      if (nem && AS.ids.indexOf(nem) >= 0 && C.R.chance(0.8)) { var np = findP(C, nem); if (np) post(C, 'tripp', 'ana', fill('{n} is an all star. so is a guy i would start over him on a team of guys i made up. we live in a society', { n: sur(np.name) }), { dt: 280, k: 'take', ab: ['p:' + nem], g: ['#AllStar'] }); }
      if (snub && !snub.isMe && C.R.chance(0.6)) post(C, 'steele', 'ana', fill('ALL-STAR SNUB OF THE CENTURY: {n}. {v} A NIGHT. LEFT OFF. I AM SICK. 🤢', { n: snub.name.toUpperCase(), v: f1(snub.val) }), { dt: 300, k: 'take', g: ['#AllStar'] });
    }
    // your awards
    var aw = st.awards || [];
    if (aw.length && !w.done['aw:' + s] && st.phase !== 'regular') {
      w.done['aw:' + s] = 1;
      aw.forEach(function (a, i) {
        if (a === 'All-Star') return;
        var nm = { MVP: 'Most Valuable Player', 'Rookie of the Year': 'Rookie of the Year', 'All-League': 'All-League selection', 'Scoring title': 'scoring champion' }[a] || a;
        post(C, 'league', 'news', fill('{me} of the {T} is the {Y} {aw}. 🏆', { me: P.name, T: C.S.myTeam(st).name, Y: Y, aw: nm }), { dt: 210 + i * 6, k: 'official', ab: ['me'], g: ['me', '#Awards'], aw: { a: a.toUpperCase(), pid: 'me', n: P.name, tid: P.teamId }, mag: a === 'MVP' ? 3 : 1.8 });
        if (a === 'MVP') {
          post(C, 'dyn', 'news', fill('🚨 {ME} IS YOUR {Y} MVP. 🚨 Full reaction from the desk on the next DYNAMITE.', { ME: P.name.toUpperCase(), Y: Y }), { dt: 214, k: 'breaking', bk: 1, ab: ['me'], g: ['me', '#MVP'], mag: 3 });
          ['deac', 'tone', 'tripp', 'duke'].forEach(function (h, j) {
            var op = hostOp(C, h), M = { me: P.name, P: sur(P.name), city: C.S.myTeam(st).city };
            var pl = { deac: op >= 0 ? ['{me} is the MVP and it was not close. I said it in January. I\'m saying it again. Period.'] : ['{me} is the MVP. I had my doubts. The numbers didn\'t. Congratulations.'],
              tone: ['MVP {P}!!! Young fella did it 🏆 Unc is proud. Put some gravy on that trophy 🍗'], tripp: op >= 0 ? ['told yall. MVP. i have never been wrong (about this)'] : ['{me} won mvp. i have been wrong before. it was in 2009. and now'],
              duke: ['MVP! Lord have mercy, that young fella done did it'] }[h];
            post(C, h, 'ana', h === 'duke' ? dukeSay(C, pl, M) : line(C, h, pl, M), { dt: 240 + j * 20, k: 'take', ab: ['me'], g: ['#MVP'], x: { me: 1 } });
          });
        } else if (C.R.chance(0.7)) post(C, C.R.pick(['deac', 'tone', 'eli']), 'ana', fill(C.R.pick(['{a} for {me}. Earned it. Every bit.', 'Congratulations {me}, {a}. Now the hard part: doing it again.', '{me} — {a}. The numbers backed it up all season. 📊']), { a: a, me: P.name }), { dt: 260 + i * 9, k: 'take', ab: ['me'], g: ['#Awards'] });
      });
    }
    // the playoff field (v64: after the play-in, eight a conference)
    if (st.phase === 'playoffs' && st.playoff && st.playoff.fmt && st.playoff.round >= 1 && !w.done['po:' + s] && st.playoff.cseeds) {
      w.done['po:' + s] = 1;
      var cs = st.playoff.cseeds, tn = function (c, i) { var t = teamT(C, cs[c][i - 1]); return t ? t.name : '?'; };
      var half = function (c) { return c.toUpperCase() + '\n(1) ' + tn(c, 1) + ' vs (8) ' + tn(c, 8) + '\n(4) ' + tn(c, 4) + ' vs (5) ' + tn(c, 5) + '\n(2) ' + tn(c, 2) + ' vs (7) ' + tn(c, 7) + '\n(3) ' + tn(c, 3) + ' vs (6) ' + tn(c, 6); };
      post(C, 'league', 'news', 'The ' + Y + ' Hardwood League Playoffs are set. 🏆\n' + half('East') + '\n' + half('West'), { dt: 230, k: 'official', g: ['#Playoffs'], mag: 2 });
      var clist = []; ['East', 'West'].forEach(function (c) { cs[c].slice(0, 8).forEach(function (id, i) { clist.push([id, i + 1]); }); });
      try { teamClinch(C, clist); } catch (e) { warn(e); }
      if (st.playoff.made) post(C, 't:' + P.teamId, 'news', fill('WE\'RE IN. 🏆 The {T} are the #{n} seed in the {cf}. {tag}', { T: C.S.myTeam(st).name, n: st.playoff.seed, cf: st.playoff.conf, tag: teamTag(C.S.myTeam(st)) }), { rx: 'clinch', dt: 235, k: 'team', ab: ['t:' + P.teamId, 'me'], g: ['#Playoffs'], mag: 1.6 });
    }
    // your season ended
    if (st.phase === 'offseason' && !w.done['end:' + s]) {
      w.done['end:' + s] = 1;
      var b = st.playoff && st.playoff.bracket, champ = b && b.champion ? teamT(C, b.champion) : null, mine = C.S.myTeam(st), seed = st.playoff && (st.playoff.fmt ? st.playoff.made : st.playoff.seed);   // v64: the play-in alone isn't the playoffs
      try { teamOver(C, champ); } catch (e) { warn(e); }   // v32: every other team signs off its season too
      var res = (P.career.seasons.filter(function (x) { return x.season === s; })[0] || {}).result || '';
      if (!seed) {
        post(C, 't:' + mine.id, 'news', fill('Thank you for an incredible season, {c}. We\'ll be back. 💙', { c: mine.city }), { rx: 'seasonover', dt: 260, k: 'team', ab: ['t:' + mine.id] });
        post(C, 'tripp', 'ana', fill('the {T} missed the playoffs. this is actually a good thing. they get to rest. the playoffs are very tiring. ive heard', { T: mine.name }), { dt: 300, k: 'take', ab: ['t:' + mine.id], x: { coach: mine.id } });
      } else if (champ && champ.id !== mine.id) {
        post(C, 't:' + mine.id, 'news', fill('Our season comes to an end. Thank you, {c}, for every minute of it. 💙 {tag}', { c: mine.city, tag: teamTag(mine) }), { rx: 'seasonover', dt: 20, k: 'team', ab: ['t:' + mine.id, 'me'] });
        if ((P.fame || 0) >= 15) post(C, 'f:hater', 'ana', fill('{res}. And {me} wants a max deal. Lol.', { res: res || 'Out', me: P.name }), { dt: 90, k: 'fan', ab: ['me'], x: { me: -1 } });
      }
      if (champ && !w.done['ch:' + s]) {
        w.done['ch:' + s] = 1;
        var meChamp = champ.id === mine.id, ring = (champ.titles || []).length;
        post(C, 'league', 'news', fill('The {C} are the {Y} Hardwood League champions! 🏆', { C: champ.city + ' ' + champ.name, Y: Y }), { dt: 30, k: 'official', ab: ['t:' + champ.id].concat(meChamp ? ['me'] : []), g: ['t:' + champ.id, '#Finals'], mag: 3 });
        post(C, 'dyn', 'news', fill('🏆 CHAMPIONS: THE {C}. 🏆', { C: (champ.city + ' ' + champ.name).toUpperCase() }), { dt: 32, k: 'breaking', bk: 1, ab: ['t:' + champ.id], g: ['#Finals'], mag: 2.5 });
        post(C, 't:' + champ.id, 'news', fill('CHAMPIONS!!!!! 🏆🏆🏆 {tag}', { tag: teamTag(champ) }), { dt: 34, k: 'team', ab: ['t:' + champ.id], g: ['#Finals'], mag: 3 });
        post(C, 'tone', 'ana', meChamp ? fill('{me} got a ring 💍 Welcome to the club young fella. Duke, you want to hold it? 😂', { me: P.name }) : fill('Congrats to the {C} 💍 Welcome to the club. Duke, you seein\' this? That\'s what a ring look like 😂', { C: champ.name }), { dt: 50, k: 'take', g: ['#Finals'], mag: 2 });
        post(C, 'duke', 'ana', dukeSay(C, ['Congrats to them {C} boys. Anyway I\'m fine. I\'m fine.', 'Good for the {C}. Rings ain\'t everything. I got a jacket.'], { C: champ.name, city: champ.city }), { dt: 70, k: 'take', g: ['#Finals'], mag: 1.8 });
        post(C, 'memes', 'meme', 'Duke Pruitt watching another team get a ring:', { dt: 95, k: 'meme', img: { m: 'host', w: 'duke', mood: 'shock', t1: 'DUKE WATCHING', t2: 'ANOTHER RING CEREMONY' }, g: ['#Finals'], mag: 2.2 });
        var cf = fansOf(st); ['opt', 'panic', 'gripe', 'ruth', 'party', 'rivA', 'rivB'].forEach(function (k) { if (cf[k] === champ.id && !C['cf' + champ.id]) { C['cf' + champ.id] = 1; post(C, 'f:' + k, 'ana', 'WE DID IT!!!!!!! 🏆🏆🏆 I\'M CRYING IN A PARKING LOT AND I DON\'T CARE', { dt: 60, k: 'fan', g: ['#Finals'], mag: 2 }); } });
        if (meChamp) post(C, 'f:mestan', 'ana', fill('{ME} IS A CHAMPION. SAY IT WITH ME. 🏆🏆🏆', { ME: P.name.toUpperCase() }), { dt: 55, k: 'fan', ab: ['me'], g: ['#Finals'], mag: 2.5 });
        void ring;
      }
    }
  }

  // ------------------------------------------------------------------ the front office's transaction log
  function pickTxt(s) { return s.replace(/\b(\d{1,2}) 1st\b/g, function (_, n) { return (yearOf(+n) + 1) + ' 1st'; }); }
  function moveTime(C, e) {
    var off = C.st.fo && C.st.fo.off, s = C.st.season;
    if (e.ph !== 'off') return null;
    if (e.k === 'draft') return offTime(s, 'draft') + C.R.int(0, 150);
    if (e.k === 'opt' || e.k === 'waive' || e.k === 'fire') return offTime(s, 'review') + C.R.int(60, 4 * DAY);
    if (e.k === 'resign' || e.k === 'talks') return offTime(s, 'review') + C.R.int(4 * DAY, 8 * DAY);
    if (off && off.stage === 'fa') return offTime(s, 'fa', off.day) + C.R.int(0, 13 * 60);
    if (e.k === 'trade' && off && off.stage === 'resign') return offTime(s, 'trade') + C.R.int(0, 2 * DAY);
    return null;
  }
  function logPosts(C) {
    var F = C.st.fo; if (!F || !F.log) return;
    var fresh = F.log.filter(function (e) { return !e.tw; }).reverse();
    C.minor = [];
    fresh.forEach(function (e) { e.tw = 1; try { onMove(C, e); } catch (x) { warn(x); } });
    if (C.minor.length) {
      var rows = C.minor.slice(0, 7).map(function (m) { return '• ' + m; });
      if (C.minor.length > 7) rows.push('• …and ' + (C.minor.length - 7) + ' more');
      post(C, 'wire', 'news', 'Transactions:\n' + rows.join('\n'), { k: 'final', g: ['#Transactions'] });
    }
  }
  function onMove(C, e) {
    var st = C.st, S = C.S, at = moveTime(C, e), o = function (x) { x = x || {}; if (at != null && x.at == null) x.at = at + (x.dd || 0); delete x.dd; return x; };
    var A = e.t && teamT(C, e.t[0]), P = st.player, isMe = e.pid === 'me';
    var p = e.pid && !isMe ? findP(C, e.pid) : null;
    if (e.k === 'trade') return tradePosts(C, e, o);
    if (e.k === 'sign' || e.k === 'resign' || e.k === 'ext') {
      var m = /(\d+) yrs?, \$([\d.]+)M\/yr/.exec(e.txt), yrs = m ? +m[1] : 1, amt = e.amt || (m ? Math.round(+m[2] * 1000) : 0);
      var ovr = isMe ? S.ovr(P) : p ? p.ovr : 60, nm = isMe ? P.name : p ? p.name : (e.txt.split(' signs')[0] || '').replace(/^The .+? (sign|re-sign) /, '');
      var big = isMe || amt >= 18000 || ovr >= 77, tot = money(amt * yrs);
      if (!big || !A) { if (A && (amt >= 4000 || ovr >= 68)) C.minor.push(e.k === 'resign' ? A.abbr + ' re-sign ' + nm + ' (' + yrs + 'y, ' + money(amt) + ')' : A.abbr + ' sign ' + nm + ' (' + yrs + 'y, ' + money(amt) + ')'); return; }
      var tag = isMe ? 'me' : 'p:' + e.pid, M = { P: nm, S: sur(nm), T: A.name, C: A.city, yrs: yrs, amt: money(amt), tot: tot, GM: A.gm ? A.gm.name : 'the GM' };
      var kind = e.k === 'ext' ? 'ext' : e.k === 'resign' || (e.k === 'sign' && / re-signs /.test(e.txt)) ? 'resign' : 'sign';
      post(C, kind === 'sign' && !isMe ? C.R.pick(['kaplan', 'kaplan', 'b:' + A.id]) : 'kaplan', 'news', line(C, 'kaplan', kind === 'sign' ? ['{P} has agreed to a {yrs}-year, {tot} deal with the {C} {T}, sources tell HTV.', 'Sources: Free agent {P} is signing with the {T}. {yrs} years, {tot}.']
        : kind === 'ext' ? ['{P} and the {T} have agreed to a {yrs}-year extension worth {tot}, sources tell HTV.'] : ['{P} is staying in {C}. {yrs} years, {tot}, sources tell HTV.', 'Sources: The {T} and {P} have agreed on a {yrs}-year, {tot} deal to bring him back.'], M),
        o({ rx: kind === 'sign' ? 'signing' : 'resign', k: 'report', ab: [tag, 't:' + A.id], g: [tag], ct: { pid: e.pid, n: nm, tid: A.id, amt: amt, yrs: yrs }, mag: isMe ? 2.5 : 1.5, bk: isMe ? 1 : null }));
      post(C, 't:' + A.id, 'news', line(C, 't:' + A.id, kind === 'sign' ? ['Welcome to {C}, {P}! ✍️', 'It\'s official: we have signed {P}. Welcome to the family. ✍️', 'OFFICIAL: {P} is a {T}. ✍️'] : ['{P} is staying home. ✍️ #{tagT}', 'Run it back. {P} re-signs. ✍️'], Object.assign(M, { tagT: clean(A.name) })),
        o({ rx: kind === 'sign' ? 't_welcome' : 'resign', dd: 25, k: 'team', ab: [tag, 't:' + A.id], mag: isMe ? 2 : 1.2 }));
      // was he worth it? the real market value vs the deal
      var mv = 0; try { mv = C.F && C.F.marketValue ? C.F.marketValue(st, isMe ? { isMe: true, id: 'me' } : p, yrs) : 0; } catch (x) { mv = 0; }
      if (mv) {
        var r = amt / mv; M.mv = money(mv);
        post(C, r > 1.2 ? 'deac' : r < 0.85 ? 'eli' : C.R.pick(['deac', 'dorsey']), 'ana', r > 1.2 ? line(C, 'deac', ['{amt} a year for {P}. That\'s {GM} paying for the player he hopes {S} becomes. I\'ve seen that bet before. It usually loses.', 'The {T} gave {P} {tot}. I like the player. I don\'t like the number.'], M)
          : r < 0.85 ? line(C, 'eli', ['{P} at {amt} a year is the best value signing of the summer. My model had him around {mv}. 📊', 'Bargain alert: {P}, {amt}/yr. Production-per-dollar says the {T} just won the offseason. 📊'], M)
            : line(C, 'deacfair', ['{P} to the {T} at {amt} a year. Fair deal. Market price for a market player. Nobody got fleeced.', 'Good signing. {P} fits what the {T} need, and {amt} is right where it should be.'], M), o({ rx: { k: kind === 'sign' ? 'signing' : 'resign', w: A.id }, dd: 60, k: 'take', ab: [tag], x: r > 1.2 ? { gm: A.id } : null }));
        if (r > 1.25 && C.R.chance(0.6)) post(C, 'memes', 'meme', fill('{GM} handing {S} {tot}:', M), o({ dd: 110, k: 'meme', img: { m: 'gm', tid: A.id, gm: A.gm && A.gm.name, look: A.gm && A.gm.look ? copy(A.gm.look) : null, t1: (A.gm ? sur(A.gm.name) : 'THE GM').toUpperCase() + ' AT THE', t2: 'NEGOTIATING TABLE' }, ab: ['t:' + A.id], x: { gm: A.id }, mag: 1.5 }));
      }
      if (isMe) myContractPosts(C, M, kind, A, o, amt, yrs);
      else {
        var fromT = e.from ? teamT(C, e.from) : null;
        if (fromT && fromT !== A && kind === 'sign' && C.R.chance(0.7)) {
          post(C, 'okafor', 'rum', fill('{P} leaving {fc} for the {T} didn\'t come out of nowhere. People close to him say he never felt like a priority to the {ft} front office. The {ft} are now looking at a hole they\'ll have to fill.', { P: nm, fc: fromT.city, ft: fromT.name, T: A.name }),
            o({ rx: 'report', dd: 140, k: 'report', ab: [tag, 't:' + fromT.id], x: { gm: fromT.id } }));
          post(C, 'bench', 'meme', fill('{fc} fans watching {S} hold up a {T} jersey:', { fc: fromT.city, S: sur(nm), T: A.name }), o({ dd: 180, k: 'meme', img: memeImg(C, 'move', e.pid, { tid2: A.id, t1: sur(nm).toUpperCase(), t2: 'NOW PLAYING IN ' + A.city.toUpperCase() }), ab: [tag], mag: 1.4 }));
        }
        if (p && hasAcct(p) && C.R.chance(0.75)) post(C, 'p:' + p.id, 'ana', line(C, 'p:' + p.id, kind === 'sign' ? ['Excited for this next chapter. {C}, let\'s work. 🙏', 'New city. Same hunger. {T}. ✍️', '🖊️✍️🏀'] : ['Home. 🙏', 'Not going anywhere. {C} let\'s get it.', 'Unfinished business. ✍️'], M), o({ rx: kind === 'sign' ? 'p_new' : 'p_stay', dd: 90, k: 'player', ab: [tag] }));
        fanTrade(C, A, null, nm, o, kind);
      }
      if (rumorSettle) rumorSettle(C, 'sign', e.pid, A.id);
      return;
    }
    if (e.k === 'waive') {
      if (!A) return;
      var ok = p ? p.ovr >= 72 : false, nm2 = (e.txt.match(/waive (.+?)( \(|$)/) || [])[1] || 'a player';
      if (!ok) { C.minor.push(A.abbr + ' waive ' + nm2); return; }
      post(C, 't:' + A.id, 'news', fill('We have waived {P}. We thank him for his contributions and wish him the best.', { P: nm2 }), o({ rx: 'waive', k: 'official', ab: ['p:' + e.pid, 't:' + A.id] }));
      post(C, 'eli', 'ana', fill('The {T} just ate {P}\'s contract. That\'s dead money on the books for the rest of the deal. Expensive way to admit a mistake. 📊', { T: A.name, P: nm2 }), o({ rx: 'waive', dd: 50, k: 'take', ab: ['t:' + A.id], x: { gm: A.id } }));
      rumorSettle(C, 'waive', e.pid, A.id);
      return;
    }
    if (e.k === 'draft') {
      var dm = /^#(\d+) (.+?)(?: \(from the (.+?)\))?: (.+?) \((\w+), (\d+) OVR(?:, POT \d+)?\)/.exec(e.txt); if (!dm || !A) return;   // v84: the log line carries the ceiling too
      var pick = +dm[1], dn = dm[4], pos = dm[5], dov = +dm[6], dp = findP(C, e.pid), age = dp ? dp.age : 20, Y = yearOf(st.season) + 1, sch = dp && dp.col && dp.col.L && dp.col.L.length && mod('College', './college.js') ? mod('College', './college.js').D.LIST[dp.col.L[dp.col.L.length - 1][1]] : null, from = sch ? sch.name : '';
      if (pick <= 5) post(C, 'league', 'news', fill('With the {nth} pick in the {Y} Hardwood League Draft, the {C} {T} select {P}{from}.', { nth: ord(pick), Y: Y, C: A.city, T: A.name, P: dn, from: from ? ' from ' + from : '' }), o({ dd: pick * 9, k: 'official', ab: ['p:' + e.pid, 't:' + A.id], g: ['#Draft'], dr: { pick: pick, n: dn, tid: A.id, pos: pos }, mag: 2 - pick * 0.15 }));
      if (pick <= 12 || (dp && dp.flag === 'question' && pick <= 20)) {
        var gr = clamp(Math.round((dov - 52) / 3 + (22 - age) * 0.6 - pick * 0.25 + C.R.int(-1, 1)), 0, 8), G = ['D', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A'][gr];
        if (dp && dp.flag === 'question') G = 'D+';
        post(C, 'maven', 'ana', line(C, 'maven', dp && dp.flag === 'question' ? ['{T} take {P} at #{n}: {G}. I\'m sure they see something. I don\'t. Reach of the night.', '#{n} {T}: {P}. {G}. I had him in the second round of my mock and I stand by it.']
          : ['{T} take {P} at #{n}: {G}. {pos}, {age} years old{out}. {why}', 'Pick #{n}: {P} to the {T}. Grade: {G}. {why}'], { T: A.name, P: dn, n: pick, G: G, pos: posWord(pos), age: age, out: from ? ', out of ' + sch.short : '', why: gr >= 6 ? 'Best player on my board at this spot. Steal.' : gr >= 4 ? 'Solid. Fits what they need.' : 'Upside play. Bold. Possibly too bold.' }),
          o({ rx: { k: 'draftgrade', g: [G === 'D+' || gr < 4 ? 'lo' : gr >= 6 ? 'hi' : 'mid'] }, dd: pick * 9 + 4, k: 'take', ab: ['p:' + e.pid, 't:' + A.id], g: ['#Draft'] }));
      }
      if (pick <= 14 && C.R.chance(0.65)) post(C, 't:' + A.id, 'news', fill('Welcome to {C}, {P}! 🧢 #{tag}Draft', { C: A.city, P: dn, tag: clean(A.name) }), o({ rx: 't_welcome', dd: pick * 9 + 6, k: 'team', ab: ['p:' + e.pid, 't:' + A.id], g: ['#Draft'] }));
      if (pick === 1) post(C, 'tone', 'ana', fill('#1 pick {P}! Young fella, welcome to the league. First lesson: never let Duke hold your wallet 😂', { P: dn }), o({ rx: 'draftpick', dd: 30, k: 'take', g: ['#Draft'] }));
      if (pick === 2 && C.R.chance(0.7)) post(C, 'tripp', 'ana', fill('the {T} should have taken {P} first. i dont know anything about him. thats the point. mystery is value', { T: teamT(C, e.t[0]).name, P: dn }), o({ dd: 40, k: 'take', g: ['#Draft'] }));
      return;
    }
    if (e.k === 'talks') {
      var tm = /^(.+?) \((.+?)\) pulls his offer to (.+?) after (\d+) rejections/.exec(e.txt); if (!tm || !A) return;
      var isMe2 = e.pid === 'me';
      post(C, isMe2 ? 'kaplan' : 'b:' + A.id, 'news', fill('Talks between {P} and the {T} have broken down. GM {GM} has pulled the team\'s offer after {n} rounds of back-and-forth, per sources. {next}', { P: tm[3], T: A.name, GM: tm[1], n: numW(+tm[4]), next: isMe2 ? 'He will hit the open market.' : 'He\'s headed for free agency.' }),
        o({ rx: 'talks', k: 'report', ab: [isMe2 ? 'me' : 'p:' + e.pid, 't:' + A.id], x: { gm: A.id }, mag: isMe2 ? 2 : 1.2, bk: isMe2 ? 1 : null }));
      if (C.R.chance(0.6)) post(C, 'okafor', 'rum', fill('Hearing the {T} front office took {P}\'s counters personally. Relationship is not great right now. Could matter if he ever wants to come back.', { T: A.name, P: tm[3] }), o({ rx: { k: 'talks', w: A.id }, dd: 80, k: 'report', ab: [isMe2 ? 'me' : 'p:' + e.pid], x: { gm: A.id } }));
      return;
    }
    if (e.k === 'opt') {
      if (!A) return;
      var om = /^(.+?) opts out/.exec(e.txt), nm3 = om ? om[1] : (e.txt.match(/option on (.+)$/) || [])[1];
      if (p && p.ovr >= 74) post(C, 'kaplan', 'news', om ? fill('{P} is opting out of his deal with the {T} and will become a free agent, sources tell HTV.', { P: nm3, T: A.name }) : fill('The {T} have declined their option on {P}, per sources. He hits free agency.', { P: nm3, T: A.name }), o({ rx: 'talks', k: 'report', ab: ['p:' + e.pid, 't:' + A.id] }));
      else C.minor.push(om ? nm3 + ' opts out (' + A.abbr + ')' : A.abbr + ' decline option on ' + nm3);
      return;
    }
    if (e.k === 'req' && isMe) {
      var T0 = A || C.S.myTeam(st), Mq = { me: P.name, T: T0.name, C: T0.city, GM: T0.gm ? T0.gm.name : 'the GM' };
      post(C, 'kaplan', 'news', fill('Sources: {me} has requested a trade from the {T}.', Mq), o({ k: 'report', bk: 1, ab: ['me', 't:' + T0.id], g: ['me', '#TradeRequest'], mag: 2.6 }));
      post(C, 'dyn', 'news', fill('🚨 BREAKING: {ME} WANTS OUT OF {CC}. 🚨', { ME: P.name.toUpperCase(), CC: T0.city.toUpperCase() }), o({ dd: 8, k: 'breaking', bk: 1, ab: ['me'], g: ['me', '#TradeRequest'], mag: 2.2 }));
      post(C, 'deac', 'ana', fill('{me} asking out of {C} tells you how he feels about where that franchise is going. Whether {GM} agrees is the only question that matters now.', Mq), o({ rx: 'tradereq', dd: 40, k: 'take', ab: ['me'], x: { gm: T0.id } }));
      if (fansOf(st).loyal === T0.id) post(C, 'loyal', 'ana', fill('I need everyone to stay calm. I am calm. I AM CALM. {me} doesn\'t mean it. We will discuss this on an emergency episode TONIGHT.', Mq), o({ dd: 20, k: 'take', ab: ['me'], g: ['#TradeRequest'] }));
      post(C, 'f:panic', 'ana', fill('{me} wants out?? I\'m going to lie down in the street. Not in traffic. Just near it.', Mq), o({ rx: 'tradereq', dd: 30, k: 'fan', ab: ['me'] }));
      post(C, 'memes', 'meme', fill('{T} fans refreshing the app every 4 seconds after the {S} news:', { T: T0.name, S: sur(P.name) }), o({ dd: 60, k: 'meme', img: { m: 'cry', tid: T0.id, t1: T0.name.toUpperCase() + ' FANS', t2: 'REFRESHING THE APP' }, ab: ['me'], mag: 1.8 }));
      return;
    }
    if (e.k === 'req' && A) {   // v117: a league player asks out (loyalty.js)
      var nmR = p ? p.name : (/^(.+?) asks the /.exec(e.txt) || [])[1], bigR = p && p.ovr >= 80, whyR = (/for a trade\. (.+)$/.exec(e.txt) || [])[1];
      if (!nmR) return;
      post(C, bigR ? 'kaplan' : 'b:' + A.id, 'news', line(C, 'lgreq', ['Sources: {P} has asked the {T} for a trade. {why}.', '{P} wants a new team. He told the {T} front office this week, per sources. {why}.', 'The {T} have a problem: {P} has requested a trade, sources say. {why}.'], { P: nmR, T: A.name, why: whyR || 'He wants a fresh start' }),
        o({ k: 'report', bk: bigR ? 1 : null, ab: ['p:' + e.pid, 't:' + A.id], g: ['#TradeRequest'], x: { gm: A.id }, mag: bigR ? 2 : 1.3 }));
      if (bigR) post(C, 'f:panic', 'ana', fill('{S} wants out of {C}?? Nobody loves anybody anymore.', { S: sur(nmR), C: A.city }), o({ dd: 30, k: 'fan', ab: ['p:' + e.pid] }));
      return;
    }
    if (e.k === 'fire' && A) {
      var fm = /fire GM (.+?) and hire (.+)$/.exec(e.txt); if (!fm) return;
      post(C, 't:' + A.id, 'news', fill('The {T} have relieved general manager {old} of his duties. {neu} has been named general manager. We thank {oldS} for his service.', { T: A.name, old: fm[1], oldS: sur(fm[1]), neu: fm[2] }), o({ rx: 'gmfire', k: 'official', ab: ['t:' + A.id], g: ['t:' + A.id] }));
      post(C, 'deac', 'ana', fill('The {T} fired {old}. When your team misses the playoffs year after year with that payroll, somebody has to answer for it. {neu} inherits a mess. Good luck.', { T: A.name, old: fm[1], neu: fm[2] }), o({ rx: 'gmfire', dd: 60, k: 'take', ab: ['t:' + A.id] }));
      post(C, 'memes', 'meme', fill('{old} cleaning out his office at {C} HQ:', { old: fm[1], C: A.city }), o({ dd: 120, k: 'meme', img: { m: 'gm', tid: A.id, gm: fm[1], t1: sur(fm[1]).toUpperCase(), t2: 'PACKING UP THE DESK' }, ab: ['t:' + A.id], mag: 1.4 }));
      rumorSettle(C, 'fire', null, A.id);
    }
  }
  function myContractPosts(C, M, kind, A, o, amt, yrs) {
    var st = C.st, P = st.player, old = C.w.snap.tid && C.w.snap.tid !== A.id ? teamT(C, C.w.snap.tid) : null;
    M.me = P.name;
    post(C, 'dyn', 'news', fill(kind === 'sign' && old ? '🚨 BREAKING: {ME} IS SIGNING WITH THE {TT}. {yrs} YEARS, {tot}.' : kind === 'ext' ? '🚨 {ME} EXTENDS WITH THE {TT}: {yrs} YEARS, {tot}.' : '🚨 {ME} RE-SIGNS WITH THE {TT}: {yrs} YEARS, {tot}.',
      { ME: P.name.toUpperCase(), TT: A.name.toUpperCase(), yrs: yrs, tot: M.tot }), o({ rx: { k: kind === 'sign' && old ? 'signing' : 'resign', w: A.id }, dd: 5, k: 'breaking', bk: 1, ab: ['me'], g: ['me'], mag: 2.6 }));
    ['deac', 'tone', 'tripp', 'duke'].forEach(function (h, j) {
      if (!C.R.chance(h === 'deac' ? 0.9 : 0.55)) return;
      var pl = { deac: old ? ['{me} leaves {oc} for the {T}. {amt} a year. The {ot} will tell you they made him an offer. They didn\'t make the right one.'] : ['{me} gets {tot}. Earned or projected? I\'d say a little of both. Now go earn the rest.'],
        tone: ['{me} got PAID 💰 Young fella, first thing you buy is your mama a house. Second thing is lunch for Unc.'], tripp: ['{me} signing for {amt} a year is either a bargain or a robbery. i will decide after one (1) game'],
        duke: ['{me} done got paid! Lord have mercy.'] }[h];
      post(C, h, 'ana', h === 'duke' ? dukeSay(C, pl, Object.assign({ city: A.city }, M)) : line(C, h, pl, Object.assign({ oc: old ? old.city : '', ot: old ? old.name : '' }, M)), o({ dd: 30 + j * 25, k: 'take', ab: ['me'], g: ['me'], x: { me: 1 } }));
    });
    if (amt >= 30000) post(C, 'memes', 'meme', fill('{S} checking his bank account after signing for {tot}:', M), o({ dd: 120, k: 'meme', img: memeImg(C, 'money', 'me', { t1: sur(P.name).toUpperCase(), t2: M.tot + ' LATER' }), ab: ['me'], g: ['me'], mag: 2 }));
    if (old) {
      post(C, 't:' + old.id, 'news', fill('Thank you, {me}. {oc} will always be home. ❤️', { me: P.name, oc: old.city }), o({ rx: 't_thanks', dd: 45, k: 'team', ab: ['me'] }));
      var F = fansOf(st);
      if (F.loyal === old.id) post(C, 'loyal', 'ana', fill('{me} chose the {T}. Fine. FINE. Unfollowing. Refollowing. Unfollowing again. I need a minute.', { me: P.name, T: A.name }), o({ dd: 70, k: 'take', ab: ['me'] }));
      post(C, 'f:panic', 'ana', F.panic === old.id ? fill('{me} is gone. I bought his jersey in three colors. THREE.', { me: P.name }) : fill('Welcome to the family, {me}!!', { me: P.name }), o({ rx: F.panic === old.id ? null : { k: 't_welcome', w: A.id }, dd: 80, k: 'fan', ab: ['me'] }));
    }
    rumorSettle(C, 'sign', 'me', A.id);
  }
  function tradePosts(C, e, o) {
    var st = C.st, m = /^TRADE: The (.+?) get (.+?); the (.+?) get (.+)$/.exec(e.txt), A = teamT(C, e.t[0]), B = teamT(C, e.t[1]);
    if (!m || !A || !B) return;
    var aGets = pickTxt(m[2]).split(', '), bGets = pickTxt(m[4]).split(', ');
    var tr = (st.fo.trades || []).filter(function (x) { return x.a === A.id && x.b === B.id && x.s === e.s; }).pop() || { aGot: [], bGot: [] };
    var ids = tr.aGot.concat(tr.bGot), meIn = ids.indexOf('me') >= 0, P = st.player;
    var pl = function (id) { return id === 'me' ? { id: 'me', name: P.name, ovr: C.S.ovr(P), isMe: 1, age: P.age } : findP(C, id); };
    var aIn = tr.aGot.map(pl).filter(Boolean), bIn = tr.bGot.map(pl).filter(Boolean);
    var best = aIn.concat(bIn).sort(function (x, y) { return (y.ovr || 0) - (x.ovr || 0); })[0];
    var star = meIn || (best && (best.ovr >= 80 || best.superstar)), deadline = e.ph !== 'off', tag = '#' + (deadline ? 'TradeDeadline' : 'Trades');
    var val = function (list) { return list.reduce(function (s, x) { var v = C.F && C.F.ovrValue ? C.F.ovrValue(x.ovr || 60) : (x.ovr || 60) * 400; return s + v * (x.age <= 24 ? 1.15 : x.age >= 31 ? 0.75 : 1); }, 0); };
    var pk = function (l) { return l.filter(function (s) { return / 1st/.test(s); }).length * 9000; };
    var vA = val(aIn) + pk(aGets), vB = val(bIn) + pk(bGets), winner = vA >= vB ? A : B, loser = winner === A ? B : A, gap = Math.abs(vA - vB) / Math.max(8000, Math.max(vA, vB));
    var M = { A: A.name, B: B.name, Ac: A.city, Bc: B.city, ag: aGets.join(', '), bg: bGets.join(', '), W: winner.name, L: loser.name, x: best ? best.name : aGets[0], X: best ? sur(best.name) : aGets[0], GM: loser.gm ? loser.gm.name : 'the GM', GMW: winner.gm ? winner.gm.name : 'the GM' };
    var abT = ['t:' + A.id, 't:' + B.id].concat(ids.map(function (id) { return id === 'me' ? 'me' : 'p:' + id; }));
    post(C, star ? 'kaplan' : C.R.pick(['kaplan', 'b:' + A.id, 'b:' + B.id]), 'news', line(C, 'kaplan', ['Sources: The {A} are acquiring {ag} from the {B}. The {B} get {bg}.', 'Trade: {A} get {ag}. {B} get {bg}, sources tell HTV.', 'The {B} are sending {bg2} to the {A} for {bg}, sources say. Deal is done.'],
      Object.assign({ bg2: aGets.join(', ') }, M)), o({ rx: { k: 'trade', w: A.id, l: B.id }, k: 'report', ab: abT, g: [tag].concat(best ? [best.isMe ? 'me' : 'p:' + best.id] : []), mag: star ? 2.2 : 1.3, bk: meIn ? 1 : null }));
    post(C, 'league', 'news', fill('OFFICIAL: The {Ac} {A} have acquired {ag} from the {Bc} {B} in exchange for {bg}.', M), o({ rx: { k: 'trade', w: A.id, l: B.id }, dd: 18, k: 'official', ab: abT, g: [tag], tr: { a: A.id, b: B.id, ag: aGets, bg: bGets }, mag: star ? 1.8 : 1 }));
    if (star && !meIn) post(C, 'dyn', 'news', fill('🚨 BREAKING: The {A} have acquired {x} in a trade with the {B}. 🚨', M), o({ rx: { k: 'trade', w: A.id, l: B.id }, dd: 10, k: 'breaking', bk: 1, ab: abT, g: [tag], mag: 2 }));
    if (meIn) {
      var from = tr.aGot.indexOf('me') >= 0 ? B : A, to = from === A ? B : A, Mm = { me: P.name, ME: P.name.toUpperCase(), F: from.name, Fc: from.city, T: to.name, Tc: to.city };
      post(C, 'dyn', 'news', fill('🚨 BREAKING: {ME} HAS BEEN TRADED TO THE {TT}. 🚨', Object.assign({ TT: to.name.toUpperCase() }, Mm)), o({ rx: { k: 'trade', w: to.id, l: from.id }, dd: 4, k: 'breaking', bk: 1, ab: ['me'], g: ['me', tag], mag: 3 }));
      post(C, 't:' + to.id, 'news', fill('Welcome to {Tc}, {me}! 🔥', Mm), o({ rx: 't_welcome', dd: 30, k: 'team', ab: ['me'], mag: 2 }));
      post(C, 't:' + from.id, 'news', fill('Thank you for everything, {me}. ❤️', Mm), o({ rx: 't_thanks', dd: 34, k: 'team', ab: ['me'], mag: 1.6 }));
      ['deac', 'tone', 'tripp', 'duke'].forEach(function (h, j) {
        var plh = { deac: ['The {T} just got {me}. The {F} got assets. In three years we\'ll know who won. Right now I know who I\'d rather have.'], tone: ['{me} to {Tc}?! Young fella packin\' his bags 🧳 Unc will help you move. For a fee.'],
          tripp: ['{me} getting traded is the best thing that ever happened to the {F}. and the {T}. and me. i dont know why. i just feel lighter'], duke: ['They done traded {me} to {Tc}. Lord.'] }[h];
        post(C, h, 'ana', h === 'duke' ? dukeSay(C, plh, Object.assign({ city: to.city }, Mm)) : line(C, h, plh, Mm), o({ rx: { k: 'tradetake', w: to.id, l: from.id }, dd: 50 + j * 22, k: 'take', ab: ['me'], g: ['me', tag] }));
      });
      post(C, 'memes', 'meme', fill('{me} finding out he lives in {Tc} now:', Mm), o({ dd: 70, k: 'meme', img: memeImg(C, 'move', 'me', { tid2: to.id, t1: sur(P.name).toUpperCase(), t2: 'NOW PLAYING IN ' + to.city.toUpperCase() }), ab: ['me'], g: ['me'], mag: 2.4 }));
      var Fn = fansOf(st);
      if (Fn.loyal === from.id) post(C, 'loyal', 'ana', fill('They traded {me}. I\'m going to need a week. The podcast is cancelled. The podcast is back. I don\'t know what I\'m saying.', Mm), o({ rx: { k: 'gripe', w: from.id }, dd: 40, k: 'take', ab: ['me'], x: { gm: from.id } }));
      if (Fn.panic === from.id) post(C, 'f:panic', 'ana', fill('WE TRADED {ME}?????? I\'M CALLING THE GM. I DON\'T HAVE HIS NUMBER. I\'M CALLING ANYWAY.', Mm), o({ rx: { k: 'gripe', w: from.id }, dd: 25, k: 'fan', ab: ['me'], x: { gm: from.id } }));
    } else {
      post(C, gap >= 0.25 ? 'deac' : C.R.pick(['deac', 'eli']), 'ana', gap >= 0.25 ? line(C, 'deac', ['I like this trade for the {W}. They gave up less than they got, and they got the best player in the deal. The best player in the deal usually wins the deal.',
        'Clear winner here: the {W}. I don\'t know what the {L} saw in this, and I\'m not sure {GM} does either.'], M)
        : line(C, 'deacfair', ['Fair trade. Both teams got what they needed. That\'s rarer than it sounds.', 'Nobody fleeced anybody here. The {A} get the player, the {B} get flexibility. Check back in a year.'], M), o({ rx: 'tradetake', dd: 50, k: 'take', ab: abT, g: [tag], x: gap >= 0.25 ? { gm: loser.id } : null }));
      if (C.R.chance(0.6)) post(C, 'tripp', 'ana', line(C, 'tripp', ['the {L} won this trade. dont ask me how. i didnt read it', 'love this for the {L}. you cant win a trade if you dont have players. think about that (i havent)', 'both teams lost this trade. somehow. i blame the {A}'], M), o({ rx: 'tradetake', dd: 75, k: 'take', ab: abT, g: [tag] }));
      if (gap >= 0.3 && C.R.chance(0.7)) post(C, 'memes', 'meme', fill('{GM} after hitting "accept" on that trade:', M), o({ dd: 110, k: 'meme', img: { m: 'gm', tid: loser.id, gm: M.GM, look: loser.gm && loser.gm.look ? copy(loser.gm.look) : null, t1: 'TRADE.EXE', t2: 'HAS STOPPED WORKING' }, ab: ['t:' + loser.id], g: [tag], x: { gm: loser.id }, mag: 1.6 }));
      if (best && !best.isMe && C.R.chance(0.5)) post(C, 'bench', 'meme', fill('{X} finding out he lives in {c} now:', { X: best.name, c: (tr.aGot.indexOf(best.id) >= 0 ? A : B).city }), o({ dd: 140, k: 'meme', img: memeImg(C, 'move', best.id, { tid2: (tr.aGot.indexOf(best.id) >= 0 ? A : B).id, t1: sur(best.name).toUpperCase(), t2: 'MOVING TO ' + (tr.aGot.indexOf(best.id) >= 0 ? A : B).city.toUpperCase() }), ab: ['p:' + best.id], mag: 1.3 }));
      if (best && best.id && hasAcct(best) && C.R.chance(0.7)) post(C, 'p:' + best.id, 'ana', line(C, 'p:' + best.id, ['Thank you {oc}. Forever grateful. Next chapter. 🙏', 'Business is business. Love to {oc} always. ❤️', '{nc}. let\'s go to work.', '📦➡️🏀'], { oc: (tr.aGot.indexOf(best.id) >= 0 ? B : A).city, nc: (tr.aGot.indexOf(best.id) >= 0 ? A : B).city }), o({ rx: 'p_bye', dd: 160, k: 'player', ab: ['p:' + best.id] }));
      fanTrade(C, A, B, M.x, o, 'trade', winner);
    }
    ids.forEach(function (id) { rumorSettle(C, 'trade', id, tr.aGot.indexOf(id) >= 0 ? A.id : B.id); });
  }
  function fanTrade(C, A, B, nm, o, kind, winner) {
    var F = fansOf(C.st);
    Object.keys(F).forEach(function (k) {
      if (['opt', 'panic', 'gripe', 'ruth', 'party', 'rivA', 'rivB'].indexOf(k) < 0) return;
      var t = F[k] === (A && A.id) ? A : B && F[k] === B.id ? B : null; if (!t || C['fx' + k + C.key] || !C.R.chance(0.6)) return;
      C['fx' + k + C.key] = 1;
      var happy = kind !== 'trade' || !winner || winner === t;
      var pool = happy ? { opt: ['I LOVE THIS. {P}!!! WE\'RE WINNING IT ALL!!!'], panic: ['ok this is good actually?? I\'m scared to be happy'], gripe: ['Fine. Took them long enough.'], ruth: ['Welcome {P}, sweetheart! I\'ll bake you something 💛'], party: ['NEW GUY PARTY 🎉 {P}!!'], rivA: ['Huge. The {R} are shaking.'], rivB: ['Huge. The {R} are shaking.'] }[k]
        : { opt: ['I trust the front office. I think. I trust them.'], panic: ['WHAT ARE WE DOING. WHAT. ARE. WE. DOING.'], gripe: ['Fleeced. Again. Fire the GM.'], ruth: ['I don\'t understand trades but I don\'t like this one.'], party: ['party cancelled. (party rescheduled)'], rivA: ['We got robbed.'], rivB: ['We got robbed.'] }[k];
      post(C, 'f:' + k, 'ana', fill(C.R.pick(pool), { P: nm, R: 'rest of the league' }), o({ rx: { k: happy ? (kind === 'trade' ? 'trade' : 'signing') : 'gripe', w: t.id }, dd: 100 + C.R.int(0, 60), k: 'fan', ab: ['t:' + t.id], x: !happy ? { gm: t.id } : null }));
    });
  }

  // ------------------------------------------------------------------ the league's news wire (MVP, retirements, the last ride)
  function newsPosts(C) {
    var w = C.w, news = (C.st.news || []).slice().reverse(), maxT = w.newsT || 0;
    news.forEach(function (n) {
      if (!n || !n.t || n.t <= (w.newsT || 0)) return;
      maxT = Math.max(maxT, n.t);
      var tx = n.text || '', m;
      if ((m = /^(.+?)(?: '(.+?)')? of the (.+?) takes home MVP \(([\d.]+) ppg\)/.exec(tx))) {
        var p = byName(C, m[1]), t = p ? teamOf(C.st, p.id) : null, Y = yearOf(C.st.season) + '-' + String(yearOf(C.st.season) + 1).slice(2);
        post(C, 'league', 'news', fill('{P} of the {T} is the {Y} Hardwood League Most Valuable Player. 🏆', { P: m[1], T: m[3], Y: Y }), { dt: 200, k: 'official', ab: p ? ['p:' + p.id] : [], g: ['#MVP'], aw: { a: 'MVP', pid: p ? p.id : null, n: m[1], tid: t ? t.id : null }, mag: 2.5 });
        var b = bias(C);
        if (p && p.id === b.nemesis) post(C, 'tripp', 'ana', fill('{S} won mvp. robbery. i am filing a complaint with the league. the league is also a complaint', { S: sur(m[1]) }), { dt: 230, k: 'take', ab: ['p:' + p.id], g: ['#MVP'] });
        else post(C, 'deac', 'ana', fill('{P} is the MVP. {ppg} a night and the best player on the floor most nights he played. No argument from me.', { P: m[1], ppg: m[4] }), { dt: 240, k: 'take', ab: p ? ['p:' + p.id] : [], g: ['#MVP'] });
        if (p && hasAcct(p)) post(C, 'p:' + p.id, 'ana', C.R.pick(['🏆🙏', 'God did. Thank you to my teammates, my coaches, my family. MVP. 🏆', 'they said I couldn\'t. 🏆']), { rx: 'p_award', dt: 260, k: 'player', ab: ['p:' + p.id], g: ['#MVP'] });
        var F = fansOf(C.st); if (p && F.stan === p.id) post(C, 'f:stan', 'ana', fill('{S} MVP. TOLD Y\'ALL FOR YEARS. YEARS.', { S: sur(m[1]).toUpperCase() }), { dt: 250, k: 'fan', ab: ['p:' + p.id], g: ['#MVP'], mag: 2 });
      } else if ((m = /^(?:LEGEND RETIRES: )?(.+?)(?: '(.+?)')? retires from the (.+?) at (\d+)/.exec(tx))) {
        var legend = /^LEGEND/.test(tx), tR = byTeamName(C, m[3]), Mr = { P: m[1], nk: m[2] ? ' "' + m[2] + '"' : '', T: m[3], age: m[4] };
        var rP = byName(C, m[1]); if (rP) { w.retp = w.retp || {}; if (w.retp[rP.id]) return; w.retp[rP.id] = 1; }
        post(C, 'league', 'news', fill('{P}{nk} has announced his retirement at {age}. Thank you for everything you gave the game. 🫡', Mr), { k: 'official', g: ['#Retirement'], mag: legend ? 2.2 : 1.4 });
        if (tR) post(C, 't:' + tR.id, 'news', fill('Thank you, {P}. Forever a {T}. 💙', Mr), { dt: 20, k: 'team', g: ['#Retirement'] });
        post(C, 'tone', 'ana', fill(legend ? 'Salute to {P}{nk}. One of the real ones. Unc played against him, they don\'t make \'em like that no more 🫡' : 'Salute to {P}. Respect the career. 🫡', Mr), { dt: 40, k: 'take', g: ['#Retirement'] });
        if (legend) post(C, 'duke', 'ana', dukeSay(C, ['Gon\' miss watchin\' {P} play. One of the good ones.'], { P: m[1], city: tR ? tR.city : 'town' }), { dt: 60, k: 'take', g: ['#Retirement'] });
      } else if ((m = /^LAST RIDE: (.+?) \((\d+)\) returns for a 20th season with the (.+)$/.exec(tx))) {
        post(C, 'htv', 'news', fill('One more year. {P} ({age}) is coming back for a 20th season with the {T}. The last ride starts now. 🐎', { P: m[1], age: m[2], T: m[3] }), { k: 'final', g: ['#LastRide'], mag: 1.6 });
        post(C, 'dorsey', 'ana', fill('Twenty seasons with one team. {P} is a pro\'s pro. Every young player should study how he takes care of himself.', { P: m[1] }), { dt: 50, k: 'take', g: ['#LastRide'] });
      } else if ((m = /^UNSIGNED: (.+?) \((\d+) OVR\) finds no deal and heads overseas/.exec(tx))) {
        post(C, 'wire', 'news', fill('{P} did not sign with a Hardwood League team and will play overseas next season.', { P: m[1] }), { k: 'final' });
        if (C.R.chance(0.5)) post(C, 'tripp', 'ana', fill('{P} going overseas is a power move. new league new him. i would also leave if this league kept asking me questions', { P: sur(m[1]) }), { dt: 60, k: 'take' });
      } else if ((m = /^HOMETOWN DISCOUNT: (.+?) (gives|turns down) (.+)$/.exec(tx))) {   // v117
        var hp = byName(C, m[1]), hab = hp ? ['p:' + hp.id] : [];
        post(C, 'kaplan', 'news', m[1] + ' ' + m[2] + ' ' + m[3] + ', sources tell HTV.', { k: 'report', ab: hab, mag: 1.4 });
        if (C.R.chance(0.6)) post(C, 'duke', 'ana', dukeSay(C, ['{P} took less to stay put. You can\'t teach that.', '{P} left money on the table for his team. That\'s an old-school man right there.'], { P: m[1], city: 'town' }), { dt: 60, k: 'take', ab: hab });
      } else if ((m = /^(REUNION|COMING HOME|END OF AN ERA|STAYING PUT): (.+)$/.exec(tx))) {   // v117
        post(C, 'htv', 'news', m[2] + '.', { k: 'final', mag: 1.4 });
      } else if ((m = /^FACE OF THE LEAGUE: (.+)$/.exec(tx))) {
        post(C, 'dyn', 'news', '🚨 ' + m[1] + '. 🚨', { rx: '-', dt: 12, k: 'breaking', bk: 1, g: ['#Draft'], mag: 2.4 });
      } else if ((m = /^COLLEGE: ([A-Z .]+): (.+)$/.exec(tx))) {   // v103: the biggest stories of the college season
        var ck = m[1], by = /CHAMPIONS|AWARDS|GENERATIONAL|RECORD|SELECTION|CINDERELLA/.test(ck) ? 'htv' : /MOCK|BOARD|STAYING|DECLARES|RISER|HYPE/.test(ck) ? 'maven' : /PORTAL|TRANSFER|STEPPING|COMMIT/.test(ck) ? 'kaplan' : 'wire';
        post(C, by, by === 'maven' ? 'ana' : 'news', (/CHAMPIONS/.test(ck) ? '🏆 ' : /GENERATIONAL/.test(ck) ? '🚨 ' : /CINDERELLA/.test(ck) ? '✨ ' : '') + (/CHAMPIONS|AWARDS|CINDERELLA/.test(ck) ? ck + ': ' : '') + m[2], { rx: '-', dt: C.R.int(5, 180), k: by === 'maven' ? 'take' : 'final', g: ['#CollegeHoops'], mag: /CHAMPIONS|GENERATIONAL/.test(ck) ? 2.2 : 1.1 });
      } else if ((m = /^APRON PENALTY: The (.+?)' pick drops (.+?) for a payroll above/.exec(tx))) {
        post(C, 'eli', 'ana', fill('The {T} pick drops {d} because of the second apron. Payroll has consequences. Fun! (For me.) 📊', { T: m[1], d: m[2] }), { rx: '-', k: 'take', g: ['#Draft'] });
      }
    });
    w.newsT = maxT;
    try { hallPosts(C); } catch (e) { warn(e); }
  }
  // v37 (Shine): retirements and Hall of Fame inductions straight from the league's book of retired players (hall.js),
  // so they are written even when a busy offseason has pushed the news line out of the wire. Each is written once.
  function hallPosts(C) {
    var H = HallM(), L = C.st.league, w = C.w; if (!H || !L.ret || !L.ret.length) return;
    w.retp = w.retp || {}; w.hofp = w.hofp || {};
    if (!w.hallInit) { w.hallInit = 1; L.ret.forEach(function (r) { if (r.out < C.st.season - 1) { w.retp[r.id] = 1; w.hofp[r.id] = 1; } }); }   // old news stays old
    var n = 0;
    L.ret.slice(-40).forEach(function (r) {
      if (n >= 6 || r.why === 'overseas') return;
      var lt = r.tid ? C.S.team(C.st, r.tid) : null, M = { P: r.name, nk: r.nickname ? ' "' + r.nickname + '"' : '', S: sur(r.name), T: lt ? lt.name : 'league', C: lt ? lt.city : 'the league', age: r.age, Y: yearOf(r.hof || r.out) + 1, res: H.resume(r) }, ab = ['p:' + r.id];
      if (!w.retp[r.id] && (r.star || r.superstar || r.hof)) {
        w.retp[r.id] = 1; n++;
        post(C, 'league', 'news', fill('{P}{nk} has announced his retirement at {age}. Thank you for everything you gave the game. 🫡', M), { k: 'official', ab: ab, g: ['#Retirement'], mag: r.superstar || r.hof ? 2.2 : 1.4 });
        if (lt) post(C, 't:' + lt.id, 'news', fill('Thank you, {P}. Forever a {T}. 💙', M), { dt: 20, k: 'team', ab: ab, g: ['#Retirement'] });
        if (hasAcct(r)) post(C, 'p:' + r.id, 'ana', line(C, 'p:' + r.id, ['That\'s a wrap. Thank you, basketball. 🏀🙏', 'Hung them up. No regrets. Thank you {C}. 🫡', 'Retired. Still checking the box scores every night though 😂', '🫡'], M), { rx: 'p_retire', dt: 30, k: 'player', ab: ab, g: ['#Retirement'] });
      } else w.retp[r.id] = 1;
      if (r.hof && !w.hofp[r.id]) {
        w.hofp[r.id] = 1; n++;
        post(C, 'league', 'news', fill('🏛️ {P}{nk} is a Hall of Famer. Class of {Y}. {res}.', M), { dt: 90, k: 'official', ab: ab, g: ['#HallOfFame'], mag: 2.4 });
        if (lt) post(C, 't:' + lt.id, 'news', fill('Forever one of ours. Congratulations, {P}, Hall of Famer. 🏛️💙', M), { dt: 110, k: 'team', ab: ab, g: ['#HallOfFame'] });
        // his account is still there, so he gets to say thank you himself
        if (hasAcct(r)) post(C, 'p:' + r.id, 'ana', line(C, 'p:' + r.id, ['Hall of Fame. 🏛️ I don\'t have the words yet. Thank you, {C}. Thank you, Mom. 🙏', 'the kid from nowhere is in the Hall of Fame. 🏛️ God did.',
          'Hall of Famer. Say it again. 🏛️', 'They put my name next to the greats. Still can\'t believe it. Thank you to every teammate I ever had. 🏛️🙏', '🏛️'], M), { rx: 'p_hof', dt: 150, k: 'player', ab: ab, g: ['#HallOfFame'], mag: 1.8 });
        post(C, 'deac', 'ana', line(C, 'deac:hof', ['{P} in the Hall of Fame. {res}. First ballot, no debate. 🏛️', 'Congratulations to {P}. {res}. That is a Hall of Fame career and it isn\'t close.', 'People will tell you about {S}\'s numbers. I\'ll tell you he made everyone around him better. Hall of Famer.'], M), { dt: 200, k: 'take', ab: ab, g: ['#HallOfFame'] });
        if (C.R.chance(0.6)) post(C, 'duke', 'ana', dukeSay(C, ['Welcome to the Hall, {S}. The food is good in here. 🏛️', '{S} a Hall of Famer. Yeah, I remember him. I remember everybody.'], M), { dt: 240, k: 'take', ab: ab, g: ['#HallOfFame'] });
      }
    });
  }
  function byName(C, n) { var T = C.st.league.teams; for (var i = 0; i < T.length; i++) for (var j = 0; j < T[i].roster.length; j++) if (T[i].roster[j].name === n) return T[i].roster[j]; var H = HallM(); return H && H.findByName ? H.findByName(C.st, n) : null; }
  function byTeamName(C, n) { var T = C.st.league.teams; for (var i = 0; i < T.length; i++) if (T[i].name === n) return T[i]; return null; }

  // ------------------------------------------------------------------ you: what changed since the last look
  function careerDiff(C) {
    var st = C.st, w = C.w, s = w.snap, P = st.player, rel = st.player.rel, F = C.F;
    if (!s.init) { snapNow(C); return; }
    if (P.nickname && s.nick !== P.nickname) {
      post(C, 'htv', 'news', fill('The league has a new name to learn: "{nk}". {me} earned it. 🔥', { nk: P.nickname, me: P.name }), { rx: 'me_up', k: 'final', ab: ['me'], g: ['me'], mag: 1.8 });
      post(C, 'tone', 'ana', fill('"{nk}" 😂 I like it. I\'m bein\' real, that\'s a real nickname. Mine was Big Tone. Took me 0 seconds to earn.', { nk: P.nickname }), { rx: 'me_up', dt: 40, k: 'take', ab: ['me'] });
      if (C.R.chance(0.6)) post(C, 'f:mestan', 'ana', fill('"{nk}" IS HERE AND HE IS NOT LEAVING. 🔥', { nk: P.nickname.toUpperCase() }), { rx: 'me_up', dt: 60, k: 'fan', ab: ['me'] });
    }
    if (P.legendOf && !s.legend) post(C, 'league', 'news', fill('{me} has been named a franchise legend of the {T}. Twenty seasons. One team. 👑', { me: P.name, T: C.S.myTeam(st).name }), { k: 'official', ab: ['me'], g: ['me'], aw: { a: 'FRANCHISE LEGEND', pid: 'me', n: P.name, tid: P.teamId }, mag: 3 });
    var fans = Math.round(P.fans || 0), mile = [100000, 1000000, 5000000, 10000000].filter(function (x) { return fans >= x && (s.fans || 0) < x; }).pop();
    if (mile) post(C, 'f:mestan', 'ana', fill('{me} just passed {n} followers on here. Day ones remember when it was {old}. 🫡', { me: P.name, n: bigNum(mile), old: bigNum(Math.max(1000, (s.fans0 || 2000))) }), { rx: 'me_up', k: 'fan', ab: ['me'] });
    // your relationships, as the outside world can see them: no numbers, just whispers when they turn
    if (rel && F) {
      var gw = F.relWord(rel.gm.v), cw = F.relWord(rel.coach.v), bad = { Strained: 1, Poor: 2, Broken: 3 };
      if ((bad[gw] || 0) > (bad[s.gw] || 0) && (bad[gw] || 0) >= 2) rumorMe(C, 'gm', gw);
      if ((bad[cw] || 0) > (bad[s.cw] || 0) && (bad[cw] || 0) >= 2) rumorMe(C, 'coach', cw);
    }
    snapNow(C);
  }
  function snapNow(C) {
    var st = C.st, s = C.w.snap, P = st.player, rel = P.rel, F = C.F;
    s.init = 1; s.nick = P.nickname || null; s.legend = P.legendOf || null; s.tid = P.teamId; s.fans = Math.round(P.fans || 0); s.fans0 = s.fans0 || s.fans;
    s.gw = rel && F ? F.relWord(rel.gm.v) : null; s.cw = rel && F ? F.relWord(rel.coach.v) : null;
  }

  // ------------------------------------------------------------------ conversations: people answering each other
  function threads(C) {
    var P = C.st.player, F = fansOf(C.st);
    C.out.forEach(function (p) {
      if (p.rep && p.rep.length) return;
      var r = C.R.f();
      if (p.a === 'tripp' && p.hint !== 'good' && r < 0.75) {
        reply(C, p, C.R.pick(['f:rivA', 'f:rivB', 'lp', 'f:gripe', 'gary', 'f:party']), line(C, 'snap', FAN_SNAP), { to: 'TrippTakes' });
        var pt = trippPoint(C, p);
        if (pt && C.R.chance(0.75)) reply(C, p, 'deac', fill(C.R.pick(DEAC_FIX), { point: pt }));
        if (C.R.chance(0.45)) reply(C, p, 'duke', 'Anyway, ' + line(C, 'duke:off', DUKE_OFF, { city: 'town' }));
        if (C.R.chance(0.3)) reply(C, p, 'tone', line(C, 'tone:roast', TONE_ROAST));
        if (C.R.chance(0.3)) reply(C, p, 'tripp', C.R.pick(['i stand by it', 'you will all apologize to me in april', 'blocked (emotionally)', 'reading these replies like theyre compliments']));
        return;
      }
      if ((p.a === 'deac' || p.a === 'tone' || p.a === 'tripp' || p.a === 'duke') && p.ab && p.ab.indexOf('me') >= 0 && r < 0.8) {
        var pos = p.x && p.x.me > 0;
        if ((P.fans || 0) >= 40000 || (P.fame || 0) >= 12) reply(C, p, pos ? 'f:mestan' : 'f:mestan', pos ? C.R.pick(['FINALLY somebody said it', '🔥🔥🔥 day ones knew', 'say it louder']) : C.R.pick(['Delete this. He\'s fine.', 'You\'ve been wrong about him since draft night.', 'Watch the next one and get back to me.']));
        if ((P.fame || 0) >= 18) reply(C, p, 'f:hater', pos ? C.R.pick(['Overreaction. One game.', 'We\'re doing this again?', 'Save this post for when he disappears in the playoffs.']) : C.R.pick(['Finally an honest analyst.', 'Thank you. THANK you.', 'Pin this.']));
        if (p.a !== 'tripp' && C.R.chance(0.35)) reply(C, p, 'tripp', pos ? 'overrated' : 'underrated');
        if (C.R.chance(0.3)) { var sa = avg(C, P); if (sa && sa.g >= 3) reply(C, p, 'eli', fill('For the record: {pts}/{reb}/{ast} on the season. Make of that what you will. 📊', { pts: f1(sa.pts), reb: f1(sa.reb), ast: f1(sa.ast) })); }
        return;
      }
      if (p.k === 'meme' && r < 0.8) {
        var n = C.R.int(1, 3);
        for (var i = 0; i < n; i++) reply(C, p, C.R.pick(['f:party', 'lp', 'f:rivA', 'f:rivB', 'f:opt', 'gary', 'linda', 'sharon', 'dan', 'f:ruth']), line(C, 'laugh', LAUGH));
        var sub = p.ab && p.ab[0] && p.ab[0].indexOf('p:') === 0 ? findP(C, p.ab[0].slice(2)) : null;
        if (sub && hasAcct(sub) && pStyle(sub) === 'funny' && C.R.chance(0.6)) reply(C, p, 'p:' + sub.id, C.R.pick(['y\'all wild 😂', 'deleting the app', 'who made this. I just want to talk', 'ok this one is funny']));
        if (p.ab && p.ab.indexOf('me') >= 0 && (P.fame || 0) >= 18 && C.R.chance(0.5)) reply(C, p, 'f:hater', C.R.pick(['this is the only accurate thing posted about him all year', '😂😂 framed']));
        return;
      }
      if (p.k === 'final' && p.sc && p.ab && p.ab.indexOf('me') >= 0 && r < 0.6) {
        var won = (p.sc.sa > p.sc.sb) === (p.sc.a === P.teamId);
        if (F.opt === P.teamId) reply(C, p, 'f:opt', won ? C.R.pick(['LET\'S GOOOO', 'TITLE TEAM', 'we\'re so back']) : C.R.pick(['still believe', 'we\'re fine!!', 'next one']));
        if (F.panic === P.teamId) reply(C, p, 'f:panic', won ? C.R.pick(['heart rate: normal (for now)', 'I can breathe again']) : C.R.pick(['I need to lie down', 'unwatchable', 'it\'s over (again)']));
        return;
      }
      if ((p.k === 'report' || p.k === 'official') && p.tr && r < 0.7) {
        reply(C, p, 'tmt', C.R.pick(['I literally made this exact trade on the machine last week. You\'re welcome, front offices.', 'Called it. (I called a different trade, but close.)', 'Now do the three-team version I posted.']));
        if (C.R.chance(0.5)) reply(C, p, 'f:gripe', C.R.pick(['fire whoever approved this', 'ok but why', 'lol']));
        return;
      }
      if (p.k === 'rumor' && r < 0.65) {
        reply(C, p, C.R.pick(['lp', 'f:gripe', 'gary']), C.R.pick(['source?', 'source: trust me bro', '🍿', 'you said this last week about a different guy', 'I\'ll believe it when @WesKaplan posts it']));
        if (C.R.chance(0.4)) reply(C, p, 'f:panic', C.R.pick(['please be fake please be fake', 'I can\'t take this right now']));
      }
    });
  }
  function trippPoint(C, p) {
    var b = bias(C), id = p.ab && p.ab[0] && p.ab[0].indexOf('p:') === 0 ? p.ab[0].slice(2) : null, x = id && findP(C, id), a = x && avg(C, x);
    if (a && a.g >= 3) {
      var stocks = f1((a.stl || 0) + (a.blk || 0));
      return C.R.pick([fill('{n} is averaging {pts}, {reb} and {ast}. That\'s not empty. That\'s the whole meal.', { n: sur(x.name), pts: f1(a.pts), reb: f1(a.reb), ast: f1(a.ast) }),
        fill('His defense is the real story: {s} steals and blocks a night. You don\'t see that in a highlight.', { s: stocks })]);
    }
    if (p.ab && p.ab[0] && p.ab[0].indexOf('t:') === 0) { var t = teamT(C, p.ab[0].slice(2)); if (t) return fill('The {T} are {rec}. The standings don\'t care about your feelings, Tripp.', { T: t.name, rec: recStr(C, t.id) }); }
    void b;
    return C.R.pick(['The league has data on this. It says no.', 'None of this matters. Defense and rebounding win. They always have.', 'There is no evidence for any of this, and Tripp knows it.']);
  }

  // ------------------------------------------------------------------ v31 ENDORSEMENTS AND SHOE DEALS (Shine)
  // Everything here is written from a real entry in st.end.log (endorse.js). Nothing is posted before it happens:
  // a knock at the door only turns into a rumor once you've answered it, and a deal is only news once you've signed.
  function EnM() { return mod('Endorse', './endorse.js'); }
  var EN_HANDLE = { swish: 'swish', vest: 'vest', boxis: 'boxis' };
  var EN_LINES = {
    welcome: {
      swish: ['Welcome to the family, {S}. Be Seen. 💜💛', '{P}. Swish. Say less. 💜💛✨', 'The brightest light in the league just got brighter. Welcome, {S}. ✨ #BeSeen'],
      vest: ['{P}. Signed. Wear the Work.', 'Welcome to The Vest, {P}. Show up every night.', 'We don\'t sign many. We signed {P}. Wear the Work.'],
      boxis: ['Welcome to the Boxi\'s family, {S}! Still lacing up since 1964. 💙', 'Big day in the shop. {P} is a Boxi\'s athlete. Ray\'s dad would be proud. 💙', 'Say hello to our newest family member: {P}. 💙👟']
    },
    // Tripp's unreasonable shoe take, by brand
    tripp: {
      swish: ['swish is a jewelry company that happens to make shoes. {S} is going to start playing in sunglasses. write it down', 'swish signing {S} means the shoe is now 40% shine and 60% shine. no shoe left. just shine', 'i was offered a swish deal once (i wasnt). i turned it down (i didnt). anyway {S} made a mistake'],
      vest: ['the vest is a shoe company named after a piece of clothing that is not a shoe. {S} has signed with a sweater. i have concerns', 'the vest shoes dont have laces they have quarterly reports. {S} is an employee now', 'you cant dunk in a vest. you cant. try it. {S} will learn'],
      boxis: ['boxis is a dad shoe. {S} signed a dad shoe deal. he is going to start mowing lawns at halftime', '{S} to boxis is the best signing of the year and i will not be explaining why', 'my uncle wore boxis to my wedding. {S} is wearing them to work. same energy. respect honestly']
    },
    duke: ['Back in my day we got one pair of shoes a season and we LIKED it', 'Shoe deals. Lord. My first shoe deal was a coupon', 'Congratulations to {S} on the shoe deal. I had a shoe deal once', 'That\'s a nice shoe. I\'d wear it to church'],
    eli: ['{B} is paying {S} {amt} a year. At {fans} followers that\'s about {per} per follower per year. Sneaker companies have models for this. Mine says: {verdict}.', 'Quick math on {S} to {B}: {amt}/yr for {yrs} years. Compared to his on-court value, {verdict}. 📊'],
    dorsey: ['{S} getting a {Bs} deal is earned. That kid works. Brands notice who shows up.', 'Grown-man take: a shoe deal is nice. Wins sell shoes. Go win, {S}.', 'Respect to {S}. I had a shoe deal for two seasons and they put the wrong number on the box.'],
    steele: ['RANKING THE SHOE DEALS IN THIS LEAGUE. {S} with {B}? Top 10. Fight me. 🧾', '{S} + {B} is the most marketable pairing in the league right now and it isn\'t close. Receipts in my bio.'],
    commercial: { swish: '{S}\'s first Swish commercial is going to be a slow-motion dunk, a wind machine and fifteen seconds of a guy in a Hawaiian shirt yelling', vest: '{S}\'s first Vest commercial: black and white, three minutes of him running stairs, one word at the end. "WORK."', boxis: '{S}\'s first Boxi\'s commercial is going to be him and an old man in a flannel fixing a pickup truck and I\'m going to cry at it' }
  };
  function enPosts(C) {
    var st = C.st, E = st.end, EN = EnM();
    if (!E || !EN) return;
    try { enLeague(C, EN); } catch (x) { warn(x); }   // v32: everybody else's deals
    if (!E.log) return;
    var P = st.player, T = myT(C), S0 = sur(P.name), pend = E.pending;
    var fresh = E.log.filter(function (e) {
      if (e.tw) return false;
      // the knock at the door is private until you answer it
      if ((e.k === 'approach' || e.k === 'war' || e.k === 'lapproach') && pend && pend.id === e.id) return false;
      return true;
    });
    if (!fresh.length) return;
    var at = 0, used = {};
    fresh.forEach(function (e) { e.tw = 1; });
    // one burst of each kind per batch: a bidding war logs twice, a season rollover can log several
    fresh.forEach(function (e) {
      var key = e.k + ':' + (e.b || e.co || ''); if (used[key]) return; used[key] = 1;
      try { enOne(C, e, EN, P, T, S0, at); } catch (x) { warn(x); }
      at += 40;
    });
  }
  function enOne(C, e, EN, P, T, S0, at) {
    var st = C.st, E = st.end, B = e.b ? EN.SHOES[e.b] : null, co = e.co ? EN.coById(st, e.co) : null;
    var Bs = B ? B.full.replace(/^The /, '') : '', M = { P: P.name, S: S0, B: B ? B.full : '', Bn: B ? B.name : '', Bs: Bs, BsU: Bs.toUpperCase(), T: T.name, C: T.city, amt: e.amt ? money(e.amt) : '', yrs: e.yrs || '', tot: e.total ? money(e.total) : e.amt && e.yrs ? money(e.amt * e.yrs) : '',
      Co: co ? co.name : '', fans: fansTxt(P.fans) };
    var rxd = { approach: 'shoerumor', war: 'shoerumor', sign: 'shoedeal', lsign: 'localdeal', decline: 'shoerumor', table: 'shoerumor', improve: 'shoerumor', withdraw: 'shoerumor', expire: 'shoerumor', expiring: 'shoerumor', sig: 'sigshoe', model: 'shoedrop' }[e.k] || null;   // v84: what the replies talk about
    var o = function (dd, x) { x = x || {}; x.dt = at + dd; if (rxd && x.rxd == null && x.rx == null) x.rxd = rxd; return x; };
    var me = ['me'], big = (e.amt || 0) >= 8000;
    var offer = e.id ? (E.offers || []).filter(function (x) { return x.id === e.id; })[0] : null;
    switch (e.k) {
      case 'approach': {   // you've answered the door: now people hear about it
        if (!offer) return;
        if (offer.st === 'walked') { post(C, 'okafor', 'rum', line(C, 'okafor', ['Talks between {B} and {P} broke down this week, sources say. Both sides could revisit later.'], M), o(10, { k: 'rumor', ab: me, g: me })); return; }
        if (offer.st !== 'table' && offer.st !== 'neg') return;   // signed or declined: those posts cover it
        var where = offer.st === 'table' ? 'The offer is sitting with his agent for now.' : 'Talks are ongoing.';
        if (e.ext) post(C, 'kaplan', 'rum', line(C, 'kaplan', ['{B} has opened extension talks with {P}, sources tell HTV. {w}'], Object.assign({ w: where }, M)), o(10, { k: 'rumor', ab: me, g: me, mag: 1.3 }));
        else post(C, C.R.chance(0.6) ? 'okafor' : 'kaplan', 'rum', line(C, 'okafor', ['{B} representatives met with {P} after the game, sources say. {w}', 'Hearing {B} has made {P} a shoe offer. {w}', 'Sources: {B} is in on {P}. First offer is on the table. {w}'], Object.assign({ w: where }, M)),
          o(10, { k: 'rumor', ab: me, g: me, mag: 1.3 }));
        if (C.R.chance(0.6)) post(C, 'f:mestan', 'ana', line(C, 'f:mestan', ['{S} IN {Bn}?? 👀👀👀', 'if {S} signs with {B} I\'m buying four pairs. FOUR.', 'manifesting {S} x {B} 🙏'], M), o(60, { k: 'fan', ab: me }));
        return;
      }
      case 'war': {
        var B2 = e.b2 ? EN.SHOES[e.b2] : null; if (!B2) return;
        if (offer && offer.st !== 'table' && offer.st !== 'neg' && offer.st !== 'signed') return;
        post(C, 'leaks', 'rum', line(C, 'leaks', ['🚨 BIDDING WAR: {B} and {B2} are both chasing {P}. Sneaker execs are not having a relaxing week.', '🚨 Sources: {B2} came in after {P} and {B} responded. This is a bidding war now.'], Object.assign({ B2: B2.full }, M)),
          o(20, { k: 'rumor', ab: me, g: me, mag: 1.6 }));
        if (C.R.chance(0.5)) post(C, 'steele', 'ana', line(C, 'steele', ['{B} vs {B2} for {S}. Whoever wins this one wins the next five years. 🧾'], Object.assign({ B2: B2.full }, M)), o(90, { k: 'take', ab: me }));
        return;
      }
      case 'sign': {
        var war = e.war && e.war.length ? EN.SHOES[e.war[0]] : null, card = { k: 'shoe', n: P.name, amt: e.amt, yrs: e.yrs, c1: B.c1, sub: B.full };
        post(C, 'kaplan', 'news', line(C, 'kaplan', e.ext ? ['{P} and {B} have agreed to an extension: {yrs} more years, {tot}, sources tell HTV.'] : war ? ['{P} is signing with {B}: {yrs} years, {tot}, sources tell HTV. He picked them over {W}.'] : ['{P} has agreed to a {yrs}-year, {tot} shoe deal with {B}, sources tell HTV.', 'Sources: {P} is a {Bs} athlete. {yrs} years, {tot}.'], Object.assign({ W: war ? war.full : '' }, M)),
          o(5, { k: 'report', ab: me, g: me, ct: card, mag: 2.2, bk: 1 }));
        post(C, EN_HANDLE[e.b], 'news', line(C, EN_HANDLE[e.b], EN_LINES.welcome[e.b], M), o(25, { k: 'team', img: brandAd(C, B, 'me'), ab: me, mag: 1.8 }));
        // the analysts on the money
        var perf = 0; try { perf = C.S.ovr(P); } catch (x) { perf = 70; }
        var per = e.amt && P.fans ? e.amt * 1000 / P.fans : 0, verdict = per > 40 ? 'they\'re paying for the future' : per > 12 ? 'fair price' : 'a bargain';
        if (C.R.chance(0.8)) post(C, 'eli', 'ana', line(C, 'eli', EN_LINES.eli, Object.assign({ per: '$' + (per >= 10 ? Math.round(per) : per.toFixed(2)), verdict: verdict }, M)), o(70, { k: 'take', ab: me }));
        if (C.R.chance(0.6)) post(C, C.R.pick(['dorsey', 'steele']), 'ana', line(C, 'dorsey', perf >= 75 ? EN_LINES.steele : EN_LINES.dorsey, M), o(100, { k: 'take', ab: me }));
        // and the jokes
        post(C, 'tripp', 'ana', line(C, 'tripp', EN_LINES.tripp[e.b], M), o(130, { k: 'take', ab: me, g: ['#TrippsTake'] }));
        if (C.R.chance(0.7)) post(C, 'duke', 'ana', dukeSay(C, EN_LINES.duke, Object.assign({ city: T.city }, M)), o(160, { k: 'take', ab: me }));
        if (big) post(C, 'memes', 'meme', line(C, 'memes', ['{S} walking into practice after the {Bs} deal:', '{S} checking his phone after {B} called:'], M), o(150, { k: 'meme', img: memeImg(C, 'money', 'me', { t1: S0.toUpperCase(), t2: e.b === 'swish' ? 'BE SEEN' : e.b === 'vest' ? 'WEAR THE WORK' : 'SINCE 1964' }), ab: me, g: me, mag: 1.8 }));
        else if (C.R.chance(0.6)) post(C, 'bench', 'meme', fill(EN_LINES.commercial[e.b], M), o(150, { k: 'meme', ab: me, mag: 1.3 }));
        post(C, 'f:mestan', 'ana', line(C, 'f:mestan', ['{S} IS A {BsU} ATHLETE 😭😭😭 we been knew', 'ordering the new {Bs} shoes right now. all of them. every color', 'my guy got a shoe deal. day ones only 🫡'], M), o(45, { k: 'fan', ab: me }));
        if (P.haters > 200 && C.R.chance(0.6)) post(C, 'f:hater', 'ana', line(C, 'f:hater', ['{B} paid {amt} a year for THAT? lol. ok', 'shoe deal for {S}. the shoes are going to brick too'], M), o(120, { k: 'fan', ab: me, x: { me: -1 } }));
        return;
      }
      case 'lsign': {
        if (!co) return;
        post(C, 'b:' + T.id, 'news', line(C, 'b:' + T.id, ['{P} is the new face of {Co} ({pr}). {amt} a year, per the company.', 'Local deal: {P} signs with {Co}. Expect to see him on the late news.', '{Co} announced {P} as its newest partner today. {amt} a year.'], Object.assign({ pr: co.product }, M)),
          o(10, { k: 'report', ab: me, g: me, ct: { k: 'local', n: P.name, amt: e.amt, yrs: e.yrs, c1: co.c1, sub: co.name } }));
        if (C.R.chance(0.5)) post(C, 'f:mestan', 'ana', line(C, 'f:mestan', ['{S} doing a {Co} ad?? I\'m going there this weekend', 'Saw {S} on the {Co} poster downtown. Took a picture with it. No shame.', '{Co} + {S} is the most {C} thing that has ever happened'], M), o(60, { k: 'fan', img: billPic(C, co, 'me'), ab: me }));
        else if (C.R.chance(0.5)) post(C, 'bench', 'meme', fill('{S}\'s {Co} commercial is going to air at 2am between a mattress ad and a lawyer and it\'s going to be the best thing on TV', M), o(80, { k: 'meme', ab: me }));
        return;
      }
      case 'decline': {
        post(C, C.R.chance(0.5) ? 'leaks' : 'intel', 'rum', line(C, 'leaks', ['👀 {P} turned down {B}?? Somebody check on {B}\'s marketing department.', 'Per reports: {P} passed on a {Bs} offer. Bold. Very bold.'], M), o(15, { k: 'rumor', ab: me, g: me, mag: 1.4 }));
        if (C.R.chance(0.6)) post(C, 'tripp', 'ana', line(C, 'tripp', ['{S} said no to {B}. correct. shoes are a distraction. play barefoot', '{S} turning down {B} is the bravest thing ive seen since i turned down a salad'], M), o(80, { k: 'take', ab: me, g: ['#TrippsTake'] }));
        if (e.b === 'swish' && C.R.chance(0.5)) post(C, 'swish', 'news', line(C, 'swish', ['Some people aren\'t ready to Be Seen. That\'s okay. We\'ll be here. 😎', 'Our door is always open. Our sunglasses are always on. ✨'], M), o(140, { k: 'team', rx: '-', mag: 1.2 }));
        return;
      }
      case 'table':
        if (C.R.chance(0.5)) post(C, 'okafor', 'rum', line(C, 'okafor', ['{B}\'s offer to {P} is still on the table, per sources. His camp is in no rush.', 'Sources: {P} hasn\'t answered {B} yet. The offer stays open for now.'], M), o(20, { k: 'rumor', ab: me, g: me }));
        return;
      case 'improve':
        post(C, C.R.pick(['leaks', 'intel']), 'rum', line(C, 'leaks', ['🚨 {B} has reportedly SWEETENED its offer to {P}. {amt} a year now.', 'Per reports: {B} went back to {P} with more money. {amt}/yr.'], M), o(20, { k: 'rumor', ab: me, g: me, mag: 1.3 }));
        return;
      case 'withdraw':
        if (B) post(C, 'okafor', 'rum', line(C, 'okafor', ['{B} has pulled its offer to {P}, sources say. The door isn\'t closed for good.', 'Sources: {B} took its offer to {P} off the table. Both sides could revisit later.'], M), o(20, { k: 'rumor', ab: me, g: me }));
        return;
      case 'expire':
        if (B && C.R.chance(0.6)) post(C, 'intel', 'rum', fill('{B}\'s offer to {P} has reportedly expired. Per reports. Per other reports.', M), o(20, { k: 'rumor', ab: me }));
        return;
      case 'expiring':   // the last season of a shoe deal: speculation season
        if (!B) return;
        post(C, 'leaks', 'rum', line(C, 'leaks', ['👀 {P}\'s {Bs} deal runs out after this season. Expect the other two brands to start circling.', '{P} is in the last year of his {Bs} deal. Hearing the phones are already ringing.'], M), o(20, { k: 'rumor', ab: me, g: me, mag: 1.3 }));
        if (C.R.chance(0.5)) post(C, 'steele', 'ana', line(C, 'steele', ['Where should {S} go when the {Bs} deal is up? Ranking his options. Thread 🧾'], M), o(110, { k: 'take', ab: me }));
        return;
      case 'end':
        if (B) post(C, 'wire', 'news', fill('{P}\'s shoe deal with {B} has ended.', M), o(10, { k: 'final', ab: me }));
        return;
      case 'sig': {
        M.name = e.name; M.short = e.short; M.thename = /^The /.test(e.name || '') ? e.name : 'the ' + e.name;
        post(C, EN_HANDLE[e.b], 'news', line(C, EN_HANDLE[e.b], ['Introducing {thename}. 👟 {P}\'s first signature shoe.', 'It\'s official: {thename}. 👟'], M), o(5, { k: 'team', img: shoePic(C, B, e.name, P, T), ab: me, g: me, ct: { k: 'sig', n: e.name, c1: B.c1, sub: P.name + ' · ' + B.full }, mag: 2.2, bk: 1 }));
        post(C, 'kaplan', 'news', fill('{P} is getting a signature shoe from {B}: {thename}. Only a handful of players in the league have one.', M), o(20, { k: 'report', ab: me, g: me, mag: 1.8 }));
        post(C, 'tripp', 'ana', line(C, 'tripp', ['a signature shoe is a participation trophy you wear on your feet. congrats {S}', 'the {short} is ugly and i want three pairs. i contain multitudes'], M), o(100, { k: 'take', ab: me, g: ['#TrippsTake'] }));
        if (C.R.chance(0.7)) post(C, 'duke', 'ana', dukeSay(C, ['They named a shoe after {S}. They named a sandwich after me once', 'Signature shoe for {S}. That\'s a big deal, young fella'], Object.assign({ city: T.city }, M)), o(150, { k: 'take', ab: me }));
        post(C, 'f:mestan', 'ana', line(C, 'f:mestan', ['THE {short} IS REAL 😭😭😭 I\'M NOT OK', 'they gave him a SIGNATURE SHOE. day ones we did it'], M), o(40, { k: 'fan', ab: me, mag: 1.6 }));
        return;
      }
      case 'model':
        if (B) post(C, EN_HANDLE[e.b], 'news', fill((/^The /i.test(e.name || '') ? e.name : 'The ' + (e.name || 'new model')) + ' drops this week. 👟', M), o(10, { k: 'team', img: shoePic(C, B, e.name, P, T), ab: me }));
        return;
      case 'promo': {
        var pk = e.pk || 'commercial';
        if (B && pk === 'commercial') post(C, 'bench', 'meme', fill(EN_LINES.commercial[e.b], M), o(40, { k: 'meme', ab: me, mag: 1.3 }));
        else if (B && pk === 'billboard') post(C, 'f:mestan', 'ana', fill('there is a FORTY FOOT {S} over the highway and I almost crashed my car 😭', M), o(40, { k: 'fan', ab: me }));
        else if (B && pk === 'camp') post(C, 'b:' + T.id, 'news', fill('{P} spent his off day at a {Bs} youth clinic, handing out shoes. The kids ran him through drills. He lost.', M), o(40, { k: 'report', ab: me }));
        else if (B && pk === 'lab') post(C, 'eli', 'ana', fill('{B} put {S} on a treadmill with forty sensors today. I would kill for that dataset. 📊', M), o(40, { k: 'take', ab: me }));
        else if (co) post(C, 'f:mestan', 'ana', fill(pk === 'appearance' ? 'Met {S} at the {Co} opening today!! He signed my hat 😭' : pk === 'photoshoot' ? 'the new {Co} poster of {S} is in the window downtown and it is hilarious' : '{S} on the late news for {Co}. Thirty seconds. Very sincere. 10/10', M), o(40, { k: 'fan', ab: me }));
        return;
      }
      case 'drop':
        if (co) post(C, 'kaplan', 'news', fill('{Co} has ended its endorsement deal with {P}, sources say. The company cited "recent public conduct."', M), o(10, { k: 'report', ab: me, g: me, mag: 1.5 }));
        return;
      default: return;
    }
  }
  // ------------------------------------------------------------------ v32 THE REST OF THE LEAGUE'S DEALS (Shine)
  // endorse.js (025-league.js) runs the same brands and companies for every player who clears the same lines you do and
  // logs what happened in st.end.lgl. Reported the way yours are, a size smaller: shoe news always gets a post, a city
  // company's new face only when people know him (or he's your teammate), a couple a batch.
  var LG_ME = {
    shoe: {
      grind: ['Officially a {Bs} athlete. Same work. New shoes. 🦾', 'Signed with {B}. Back in the gym tomorrow.'], emoji: ['{BsU} 👟🔥🙏', '👟👟👟 {Bs} fam'],
      cryptic: ['new chapter. 👟', 'they know.', '{Bs}.'], funny: ['just signed with {B}. first thing I did was ask if they make slippers', 'my mom asked if the free shoes come in her size. we are negotiating'],
      humble: ['Blessed to join the {B} family. Never forget where I came from. 🙏', 'Grateful to {B} for believing in me. Thank you God.'], loud: ['{BsU} FAMILY. LET\'S GO. 👟', 'SIGNED WITH {BsU}. BIG DAY FOR MY FAMILY.'], quiet: ['👟']
    },
    sig: { grind: ['My own shoe. Earned every stitch. 🦾'], emoji: ['{SHORT} 👟👟🔥🔥😭'], cryptic: ['{SHORT}.'], funny: ['they made a shoe with my name on it and it still doesn\'t fit my mom\'s criteria for "real job"'],
      humble: ['8 year old me is screaming. My own shoe. Thank you {B}. 🙏'], loud: ['{SHORT}. MY OWN SHOE. LET\'S GO.'], quiet: ['🙏 {SHORT}'] },
    local: { grind: ['Proud to rep {Co}. Hometown work. 🦾'], emoji: ['{Co} 🙌🏀'], cryptic: ['{Co}.'], funny: ['I am now legally obligated to love {Co}. Luckily I already did'],
      humble: ['Honored to partner with {Co}. This city means everything. 🙏'], loud: ['PROUD TO REP {Co}. {CITY} STAND UP.'], quiet: ['{Co} 🤝'] }
  };
  function enLeague(C, EN) {
    var st = C.st, E = st.end; if (!E || !E.lgl) return;
    var fresh = E.lgl.filter(function (e) { return !e.tw; }); if (!fresh.length) return;
    fresh.forEach(function (e) { e.tw = 1; });
    var myTid = st.player.teamId, at = 30, nLoc = 0, nShoe = 0;
    var weight = function (e) { return (e.k === 'sig' ? 5 : e.k === 'switch' ? 4 : e.k === 'shoe' ? 3.5 : e.k === 'war' ? 3 : e.k === 'ext' ? 2.5 : e.k === 'decline' ? 2 : e.k === 'end' ? 1 : 0.5) + Math.log(Math.max(1e4, e.fans || EN.fansOf(st, findP(C, e.pid)) || 1e4)) / Math.LN10 / 3 + (e.tid === myTid ? 2 : 0); };
    fresh.sort(function (a, b) { return weight(b) - weight(a); }).forEach(function (e) {
      var p = findP(C, e.pid); if (!p) return;
      if (e.k === 'local' || e.k === 'ldecline') { if (nLoc >= 1 || e.k === 'ldecline') return; if (e.tid !== myTid && !((e.fans || EN.fansOf(st, p)) >= 1500000 && C.R.chance(0.5)) && !C.R.chance(0.12)) return; nLoc++; }
      else if (nShoe >= 4) return; else nShoe++;
      try { enLgOne(C, EN, e, p, at); } catch (x) { warn(x); }
      at += 35;
    });
  }
  function enLgOne(C, EN, e, p, at) {
    var st = C.st, B = e.b ? EN.SHOES[e.b] : null, B0 = e.b0 ? EN.SHOES[e.b0] : null, co = e.co ? EN.coById(st, e.co) : null, T = teamOf(st, p.id) || (e.tid ? teamT(C, e.tid) : null);
    var Bs = B ? B.full.replace(/^The /, '') : '', pid = 'p:' + p.id, ab = [pid], sty = pStyle(p), mine = T && T.id === st.player.teamId;
    var M = { P: p.name, S: callName(C, p), B: B ? B.full : '', Bs: Bs, BsU: Bs.toUpperCase(), B0: B0 ? B0.full : '', B2: e.b2 && EN.SHOES[e.b2] ? EN.SHOES[e.b2].full : '', T: T ? T.name : '', CITY: T ? T.city.toUpperCase() : '',
      amt: e.amt ? money(e.amt) : '', yrs: e.yrs || '', tot: e.amt && e.yrs ? money(e.amt * e.yrs) : '', Co: co ? co.name : '', POS: posWord(p.pos).toUpperCase(), fans: fansTxt(e.fans || EN.fansOf(st, p)) };
    var rxd = { shoe: 'shoedeal', ext: 'shoedeal', 'switch': 'shoedeal', war: 'shoerumor', decline: 'shoerumor', sig: 'sigshoe', end: 'shoerumor', local: 'localdeal' }[e.k] || null;   // v84
    var o = function (dd, x) { x = x || {}; x.dt = at + dd; if (rxd && x.rxd == null && x.rx == null) x.rxd = rxd; return x; };
    var own = function (pool, dd, img) { if (hasAcct(p) && pool && pool[sty]) post(C, pid, 'ana', line(C, pid, pool[sty], M), o(dd, { k: 'player', rx: e.k === 'local' ? 'localdeal' : 'p_shoe', img: img || null, ab: ab, x: mine ? { mate: p.id } : null })); };
    var big = (e.amt || 0) >= 20000 || (e.fans || 0) >= 9000000;
    switch (e.k) {
      case 'shoe': case 'ext': case 'switch': {
        if (!B) return;
        var card = { k: 'shoe', n: p.name, amt: e.amt, yrs: e.yrs, c1: B.c1, sub: B.full };
        var who = big || mine ? 'kaplan' : 'wire';
        var pool = e.k === 'ext' ? ['{P} and {B} have agreed to an extension: {yrs} more years, {tot}, sources tell HTV.', 'Extension: {P} stays with {B}. {yrs} years, {tot}.']
          : e.k === 'switch' ? ['{P} is leaving {B0} for {B} when his deal runs out: {yrs} years, {tot}, sources tell HTV.', 'Sources: {P} has signed with {B}. {yrs} years, {tot}. He moves over from {B0} next season.']
            : e.war ? ['{P} is signing with {B}: {yrs} years, {tot}, sources tell HTV. {B2} was in on him too.'] : ['{P} has agreed to a {yrs}-year, {tot} shoe deal with {B}, sources tell HTV.', 'Sources: {P} is a {Bs} athlete. {yrs} years, {tot}.', 'SHOE DEAL: {P} ({T}) signs with {B}. {yrs} years, {tot}.'];
        post(C, who, 'news', line(C, who + ':lgshoe', pool, M), o(5, { k: 'report', ab: ab, ct: card, mag: big ? 1.8 : 1.2, bk: big && e.k !== 'ext' ? 1 : null }));
        if (e.k !== 'ext' && C.R.chance(big ? 0.9 : 0.6)) post(C, EN_HANDLE[e.b], 'news', line(C, EN_HANDLE[e.b], EN_LINES.welcome[e.b], M), o(20, { k: 'team', img: brandAd(C, B, p.id), ab: ab, mag: 1.3 }));
        own(LG_ME.shoe, C.R.int(40, 140), C.R.chance(0.5) ? shoePic(C, B, '') : null);
        if (e.k === 'switch' && C.R.chance(0.6)) post(C, C.R.pick(['memes', 'bench']), 'meme', line(C, 'memes:lgsw', ['{B0}\'s marketing department when they saw the {P} news:', 'the {B0} group chat right now: 💀💀💀', '{P} leaving {B0} for {B} is the sneaker version of a trade request'], M), o(90, { k: 'meme', ab: ab, mag: 1.3 }));
        if (big && C.R.chance(0.5)) post(C, 'tripp', 'ana', line(C, 'tripp', EN_LINES.tripp[e.b], M), o(120, { k: 'take', ab: ab, g: ['#TrippsTake'] }));
        else if (C.R.chance(0.3)) post(C, 'eli', 'ana', line(C, 'eli:lg', ['{B} is paying {P} {amt} a year with {fans} followers. That\'s the market now. 📊', '{S} to {B}: {amt}/yr. On-court value says fair. Follower math says {B} knows something.'], M), o(110, { k: 'take', ab: ab }));
        return;
      }
      case 'war':
        if (!B) return;
        post(C, C.R.chance(0.6) ? 'leaks' : 'okafor', 'rum', line(C, 'leaks:lgwar', ['🚨 {B} and {B2} are both chasing {P}. Sneaker execs are not having a relaxing week.', 'Sources: {B} made {P} a shoe offer and {B2} came in right behind it. Bidding war.'], M), o(5, { k: 'rumor', ab: ab, mag: 1.3 }));
        return;
      case 'decline':
        if (!B) return;
        post(C, C.R.pick(['okafor', 'intel']), 'rum', line(C, 'okafor:lgdec', e.cur ? ['{P} passed on a {Bs} offer this week, sources say. He\'s staying put for now.', 'Per sources: {B} came for {P}. He said no. Loyalty, or leverage.'] : ['{P} turned down {B}, sources say. Betting on himself.', 'Hearing {P} passed on a {Bs} deal. He thinks the bigger brands are coming.'], M), o(5, { k: 'rumor', ab: ab }));
        return;
      case 'sig':
        if (!B) return;
        M.thename = /^The /.test(e.name || '') ? e.name : 'the ' + e.name; M.SHORT = e.short;
        post(C, EN_HANDLE[e.b], 'news', line(C, EN_HANDLE[e.b] + ':lgsig', ['Introducing {thename}. 👟 {P}\'s first signature shoe.', 'It\'s official: {thename}. 👟'], M), o(5, { k: 'team', img: shoePic(C, B, e.name, p, T), ab: ab, ct: { k: 'sig', n: e.name, c1: B.c1, sub: p.name + ' · ' + B.full }, mag: 1.8, bk: 1 }));
        own(LG_ME.sig, C.R.int(30, 90), shoePic(C, B, e.name, p, T));
        if (C.R.chance(0.5)) post(C, 'tripp', 'ana', line(C, 'tripp:lgsig', ['a signature shoe is a participation trophy you wear on your feet. congrats {S}', 'the {SHORT} is ugly and i want three pairs. i contain multitudes'], M), o(120, { k: 'take', ab: ab, g: ['#TrippsTake'] }));
        return;
      case 'end':
        if (!B || !big) return;
        post(C, 'leaks', 'rum', line(C, 'leaks:lgend', ['👀 {P}\'s {Bs} deal is up. He\'s a free agent on the shoe market.', '{P} is officially out of his {Bs} deal. All three brands will be calling.'], M), o(5, { k: 'rumor', ab: ab }));
        return;
      case 'local':
        if (!co) return;
        post(C, T ? 'b:' + T.id : 'wire', 'news', line(C, 'b:lgloc', ['{P} is the new face of {Co}. {amt} a year, per the company.', 'Local deal: {P} signs with {Co} ({pr}).', '{Co} announced {P} as its newest partner today.'], Object.assign({ pr: co.product }, M)),
          o(5, { k: 'report', ab: ab, ct: { k: 'local', n: p.name, amt: e.amt, yrs: e.yrs, c1: co.c1, sub: co.name } }));
        if (C.R.chance(0.5)) own(LG_ME.local, C.R.int(30, 120), C.R.chance(0.6) ? billPic(C, co, p.id) : null);   // v32: the billboard, as he saw it
        return;
      default: return;
    }
  }
  function fansTxt(n) { n = +n || 0; return n >= 1e6 ? (Math.round(n / 1e5) / 10) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(Math.round(n)); }

  // ------------------------------------------------------------------ rumors
  // A rumor is a post plus a record in st.tw.rum: { p (post id), k (kind), pid, tid, to, src, s (season), soft, st }.
  // Nothing about a rumor is decided when it is posted. It is settled later against what really happened: a trade, a
  // signing, a firing, or the window closing with nothing done. Hard claims ("X to the Y is DONE") are graded right or
  // wrong and count toward the account's record; soft ones ("teams are calling about X") are confirmed if something
  // happens and otherwise just fade ("no deal"). Reliable insiders mostly report soft things they can stand behind;
  // aggregators make hard claims about anything. Hidden numbers (relationships) are never printed: only what a reporter
  // could see (minutes, records, who made offers, what a team pays).
  function rumor(C, src, text, rec, o) {
    o = o || {};
    rec.src = src; rec.s = C.st.season; rec.ph = C.st.phase === 'offseason' ? 'off' : 'season';
    if (rec.pid && rec.pid !== 'me' && !rec.spec) (C.w.arc.rumP = C.w.arc.rumP || {})[rec.pid] = C.st.season;
    o.k = o.k || (rec.spec ? 'spec' : rec.soft || /^(kaplan|okafor|b:)/.test(src) ? 'report' : 'rumor');
    o.rum = rec;
    var ab = o.ab || []; if (rec.pid) ab.push(rec.pid === 'me' ? 'me' : 'p:' + rec.pid); if (rec.tid) ab.push('t:' + rec.tid); if (rec.to) ab.push('t:' + rec.to); o.ab = ab;
    if (rec.pid === 'me') o.x = Object.assign({ rumor: 1 }, o.x || {});
    return post(C, src, 'rum', text, o);
  }
  function openRum(w, f) { return w.rum.filter(function (r) { return r.st === 'o' && f(r); }); }
  function setRs(C, r, v) {
    r.st = v;
    var w = C.w, p = null;
    for (var i = 0; i < w.posts.length; i++) if (w.posts[i].id === r.p) { p = w.posts[i]; break; }
    if (p) p.rs = v;
    if (!r.soft && (v === 'y' || v === 'n' || v === 'h')) { var c = w.cred[r.src] = w.cred[r.src] || [0, 0]; c[v === 'n' ? 1 : 0]++; }
    return p;
  }
  // something happened to a player or team: does it settle any rumor?
  function rumorSettle(C, kind, pid, tid) {
    var w = C.w;
    openRum(w, function (r) { return (pid && r.pid === pid) || (!pid && r.tid === tid); }).forEach(function (r) {
      var v = null;
      if (kind === 'trade') v = r.k === 'fa' || r.k === 'resign' ? null : r.to ? (r.to === tid ? 'y' : 'h') : 'y';
      else if (kind === 'sign') v = r.tos ? (r.tos.indexOf(tid) >= 0 ? 'y' : 'x') : r.k === 'fa' ? (r.to === tid || (r.to2 && r.to2 === tid) ? 'y' : 'n') : r.k === 'resign' ? (r.tid === tid ? 'y' : 'n') : r.soft && r.tid && r.tid !== tid ? 'y' : r.k === 'trade' && r.to ? (r.to === tid ? 'y' : null) : null;
      else if (kind === 'waive') v = r.soft ? 'y' : null;
      else if (kind === 'fire') v = r.k === 'gmfire' ? 'y' : null;
      if (!v) return;
      var p = setRs(C, r, v);
      if (!p) return;
      var src = acct(C.st, r.src) || {};
      if (v === 'y' && (src.tier === 'insider') && C.R.chance(0.8)) post(C, r.src, 'news', C.R.pick(['As reported. ✅', 'Reported this {ago} ago. Done. ✅', 'Confirmed. ✅']).replace('{ago}', agoWords(p.at, C.t0)), { q: p.id, k: 'report', rx: 'pickhit', dt: C.R.int(20, 90), ab: p.ab, mag: 1.2 });
      else if (v === 'y' && src.tier === 'rumor') post(C, r.src, 'news', C.R.pick(['WE TOLD YOU 🚨✅', 'LEAKS NEVER MISS (sometimes miss) ✅', 'Called it. Again. 🚨']), { q: p.id, k: 'rumor', rx: 'pickhit', dt: C.R.int(20, 90), ab: p.ab, mag: 1.4 });
    });
  }
  function agoWords(at, now) { var d = Math.max(1, Math.round((now - at) / DAY)); return d >= 14 ? Math.round(d / 7) + ' weeks' : d + (d === 1 ? ' day' : ' days'); }
  // windows closing: the deadline passing, free agency ending, a new season
  function rumorsSettleNight(C) {
    var F = C.F, st = C.st, dl = F && F.deadlineWeek ? F.deadlineWeek(st) : 14, misses = {};
    openRum(C.w, function (r) {
      if (r.k === 'trade' && r.ph === 'season') return r.s < C.season || C.night.po || C.night.week > dl;
      if (r.k === 'gmfire' || r.ph === 'off') return r.s < C.season - 0 && st.phase !== 'offseason' && r.s < st.season;
      if (r.soft) return r.s < C.season - 1;
      return r.s < C.season;
    }).forEach(function (r) { var p = setRs(C, r, r.soft ? 'x' : 'n'); if (p && !r.soft) misses[r.src] = (misses[r.src] || 0) + 1; });
    Object.keys(misses).forEach(function (k) {
      var c = C.w.cred[k]; if (!c || !(acct(st, k) || {}).tier || acct(st, k).tier !== 'rumor' || !C.R.chance(0.6)) return;
      post(C, C.R.pick(['bench', 'lp']), 'meme', fill('@{h} is now {w}-{l} on "done deals" 💀', { h: acct(st, k).handle, w: c[0], l: c[1] }), { dt: 200, k: 'meme', mag: 1.2 });
    });
    C.w.rum = C.w.rum.filter(function (r) { return r.st === 'o' || r.s >= C.season - 1; }).slice(-80);
    // the GM hot seat, late in the season
    if (!C.night.po && C.night.week >= Math.round(regN(C.st) * 0.72) && !C.w.done['hot:' + C.season] && C.R.chance(0.5)) {
      var rk = rankMap(C), n = st.league.teams.length;
      var hot = st.league.teams.filter(function (t) { var g = t.gm; return g && (C.season - g.hired + 1) >= 3 && (t.fo.miss || 0) >= 1 && g.rep <= 42 && (rk[t.id] || {}).rank > n - 10; })[0];
      if (hot) { C.w.done['hot:' + C.season] = 1; rumor(C, 'okafor', fill('Hearing ownership in {c} is running out of patience with GM {GM}. Another season without the playoffs and there could be a change at the top.', { c: hot.city, GM: hot.gm.name }), { k: 'gmfire', tid: hot.id, soft: 1 }, { dt: 180, x: { gm: hot.id } }); }
    }
  }
  function rumorsAtSeasonStart(C) {
    openRum(C.w, function (r) { return r.s < C.st.season; }).forEach(function (r) { setRs(C, r, r.soft ? 'x' : 'n'); });
  }

  // who might be moved, and why (what a reporter could find out)
  function tradeCands(C) {
    var st = C.st, F = C.F, rk = rankMap(C), n = st.league.teams.length, out = [], rp = C.w.arc.rumP = C.w.arc.rumP || {};
    Object.keys(rp).forEach(function (k) { if (rp[k] < st.season - 2) delete rp[k]; });
    st.league.teams.forEach(function (t) {
      var r = rk[t.id] || { rank: 15 }, bad = r.rank > n - 10, tier = 0;
      try { tier = F ? F.tierOf(F.payroll(st, t)) : 0; } catch (e) { tier = 0; }
      t.roster.forEach(function (p) {
        if (p.ovr < 68) return;
        var sc = 0, why = null;
        if (p.req) { sc += 3; why = 'req'; }   // v117
        if (!why && (p.gr || 0) <= -30) { sc += 2.2; why = 'gm'; }
        if (bad && p.age >= 29 && p.ovr >= 72) { sc += 2; why = why || 'sell'; }
        if (tier >= 2 && p.ct && p.ct.amt >= 15000) { sc += 1.5; why = why || 'money'; }
        if ((p.cr || 0) <= -35) { sc += 1; why = why || 'coach'; }
        if (p.ct && p.ct.end === st.season && bad) { sc += 0.8; why = why || 'exp'; }
        var last = rp[p.id];
        if (last != null && last >= st.season - 1 && why !== 'gm') return;   // they reported him lately: old news
        if (sc > 0) out.push({ p: p, t: t, sc: sc + (p.ovr - 68) / 12 + C.R.f() * 1.2, why: why, tier: tier });
      });
    });
    var seenT = {};
    return out.sort(function (a, b) { return b.sc - a.sc; }).filter(function (c) { if (seenT[c.t.id]) return false; seenT[c.t.id] = 1; return true; });
  }
  function contenders(C, not) { var rk = rankMap(C); return C.st.league.teams.filter(function (t) { return t.id !== not && (rk[t.id] || {}).rank <= 10; }); }
  function minutesTrend(C, p) {
    var g = (p.gl || []).filter(function (x) { return x[0] === C.st.season && !x[1]; }); if (g.length < 3) return null;
    var a = avg(C, p); if (!a || !a.min) return null;
    var recent = (g[0][9] + g[1][9] + g[2][9]) / 3;
    return recent < a.min - 4 ? { now: Math.round(recent), was: Math.round(a.min) } : null;
  }
  // in-season: a few rumors a week as the deadline gets close
  function rumorTick(C, week) {
    var st = C.st, F = C.F, dl = F && F.deadlineWeek ? F.deadlineWeek(st) : 14, w = C.w, n = 0;
    var cands = tradeCands(C), used = {};
    openRum(w, function () { return true; }).forEach(function (r) { if (r.pid) used[r.pid] = 1; });
    var fresh = cands.filter(function (c) { return !used[c.p.id]; });
    var near = week >= dl - 4 && week <= dl, M = function (c) { var a = avg(C, c.p); return { P: c.p.name, S: sur(c.p.name), T: c.t.name, C: c.t.city, amt: c.p.ct ? money(c.p.ct.amt) : '', ppg: a ? f1(a.pts) : '?', coach: c.t.coach ? sur(c.t.coach.name) : 'the coach', GM: c.t.gm ? c.t.gm.name : 'the GM' }; };
    if (week >= 4 && week <= dl && fresh.length && C.R.chance(near ? 0.95 : 0.45)) {
      var c = fresh[0], m = M(c);
      var txt = { req: ['Teams have been calling the {T} about {P} since he asked out, sources say. The {T} want a real offer before they do anything.', 'Sources: {P} still wants a trade, and the {T} are listening.'],
        gm: ['Sources describe the relationship between {P} and the {T} front office as strained. Don\'t be surprised if his name comes up before the deadline.'],
        sell: ['Sources: The {T} have started taking calls on {P} as they figure out what the rest of this season is.', 'The {T} are listening on veterans, including {P}, sources tell HTV. Nothing is close.'],
        money: ['The {T} want to get under the second apron, and {P}\'s {amt} salary is the one teams are asking about, sources say.'],
        coach: ['Word around the {T} is that {P} and Coach {coach} haven\'t been on the same page lately. Worth watching as the deadline gets close.'],
        exp: ['{P} is in the last year of his deal and the {T} are {rec}. Teams have called. The {T} are listening, sources say.'] }[c.why] || ['Teams are calling about {P}, sources say.'];
      m.rec = recStr(C, c.t.id);
      rumor(C, c.why === 'gm' || c.why === 'coach' ? 'b:' + c.t.id : 'kaplan', line(C, 'rumk', txt, m), { k: 'trade', pid: c.p.id, tid: c.t.id, soft: 1 }, { x: c.t.id === st.player.teamId ? { gm: c.t.id } : null, mag: 1.3 });
      n++;
      // and somebody with worse sources takes it all the way
      if (C.R.chance(0.7)) {
        var dest = C.R.pick(contenders(C, c.t.id));
        if (dest) rumor(C, C.R.pick(['leaks', 'intel']), line(C, 'rumh', ['🚨 HEARING {P} TO THE {D} IS DONE. ANNOUNCEMENT SOON 🚨', '🚨🚨 {P} has told the {T} he wants out. {D} are the frontrunner. 🚨🚨', 'Per reports, the {D} and {T} have discussed a framework for {P}. Stay tuned. 👀'], Object.assign(m, { D: dest.name })),
          { k: 'trade', pid: c.p.id, tid: c.t.id, to: dest.id }, { dt: C.R.int(60, 400), mag: 1.2 });
      }
    }
    if (n < 2 && week >= 3 && C.R.chance(0.22)) {   // a coach and a player, as the minutes show it
      var cc = cands.filter(function (x) { return (x.p.cr || 0) <= -30 && !used[x.p.id]; }).map(function (x) { return { x: x, mt: minutesTrend(C, x.p) }; }).filter(function (y) { return y.mt; })[0];
      if (cc) { var m2 = M(cc.x); m2.now = cc.mt.now; m2.was = cc.mt.was;
        rumor(C, C.R.chance(0.5) ? 'b:' + cc.x.t.id : 'okafor', line(C, 'rumc', ['{P}\'s minutes are down to {now} a night over his last three games (he\'s at {was} on the season). Word is he and Coach {coach} haven\'t been on the same page.', 'Something is up in {C}. {P} has played {now} minutes a game lately, down from {was}. Not a coincidence, I\'m told.'], m2),
          { k: 'coach', pid: cc.x.p.id, tid: cc.x.t.id, soft: 1 }, { x: { coach: cc.x.t.id } }); n++; }
    }
    if (C.R.chance(0.16)) {   // completely baseless, every so often
      var stars = []; st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (p.superstar) stars.push({ p: p, t: t }); }); });
      var s = C.R.pick(stars), d = s && C.R.pick(st.league.teams.filter(function (t) { return t !== s.t; }));
      if (s && d) rumor(C, C.R.pick(['leaks', 'intel', 'tmt']), C.R.chance(0.5) ? fill('{P} has quietly told friends he wants to play in {C}. 👀', { P: s.p.name, C: d.city })
        : fill('Made this on the trade machine: {D} get {P}, {T} get two starters and a {Y} 1st. Somebody call {GM}. 📲', { D: d.name, P: s.p.name, T: s.t.name, Y: yearOf(st.season) + 2, GM: d.gm ? d.gm.name : 'the GM' }), { k: 'trade', pid: s.p.id, tid: s.t.id, to: d.id, spec: 1 }, {});
    }
    // you
    var P = st.player, T = C.S.myTeam(st);
    if (P.tradeReq && P.tradeReq.s === st.season && !w.done['req:' + st.season] && C.R.chance(0.7)) {
      w.done['req:' + st.season] = 1;
      var d2 = C.R.pick(contenders(C, T.id));
      rumor(C, 'kaplan', fill('Teams have called the {T} about {me} since his trade request. The {T} aren\'t expected to move him before the summer, sources say.', { T: T.name, me: P.name }), { k: 'trade', pid: 'me', tid: T.id, soft: 1 }, { mag: 2 });
      if (d2) rumor(C, 'leaks', fill('🚨 {ME} TO THE {D}. YOU HEARD IT HERE FIRST 🚨', { ME: P.name.toUpperCase(), D: d2.name.toUpperCase() }), { k: 'trade', pid: 'me', tid: T.id, to: d2.id }, { dt: 300, mag: 1.8 });
    }
    var c0 = P.contract;
    if (c0 && c0.end === st.season && week >= dl + 1 && !w.done['fa?:' + st.season] && C.R.chance(0.35)) {
      w.done['fa?:' + st.season] = 1;
      rumor(C, 'okafor', fill('{me} is in the last year of his deal, and the people around him are in no hurry. Expect him to at least listen this summer.', { me: P.name }), { k: 'mfa', pid: 'me', tid: T.id, soft: 1 }, { mag: 1.6 });
    }
  }
  function rumorMe(C, who, word) {
    var st = C.st, P = st.player, T = C.S.myTeam(st);
    if (who === 'gm') {
      rumor(C, 'okafor', fill(word === 'Broken' ? 'Things between {me} and the {T} front office have gotten ugly, according to people familiar with the situation. Neither side is talking about it publicly.'
        : 'Things between {me} and the {T} front office have cooled, people familiar with the situation say. Nothing dramatic. Yet.', { me: P.name, T: T.name }), { k: 'mgm', pid: 'me', tid: T.id, soft: 1 }, { mag: 1.8 });
      var d = C.R.pick(contenders(C, T.id));
      if (d && C.R.chance(0.6)) rumor(C, 'leaks', fill('👀 {me} unhappy in {C}? Hearing the {D} are monitoring the situation closely 👀', { me: P.name, C: T.city, D: d.name }), { k: 'trade', pid: 'me', tid: T.id, to: d.id }, { dt: 240, mag: 1.4 });
    } else {
      var g = (st.gameLog || []).filter(function (x) { return x.s === st.season && x.line; }).slice(-3), mins = g.map(function (x) { return x.line[2]; });
      var mt = mins.length ? Math.round(mins.reduce(function (a, b) { return a + b; }, 0) / mins.length) : null;
      rumor(C, 'b:' + T.id, fill(mt != null ? '{me} has played {m} minutes a game over his last {n}. There\'s some frustration on both sides, I\'m told. Coach {co} was asked about it and said "we\'re fine."' : 'There\'s some frustration between {me} and Coach {co}, I\'m told. Both sides say "we\'re fine."',
        { me: P.name, m: mt, n: numW(mins.length), co: T.coach ? sur(T.coach.name) : '' }), { k: 'mcoach', pid: 'me', tid: T.id, soft: 1 }, { x: { coach: T.id }, mag: 1.6 });
    }
  }
  // free agency: real offers, reported by people who know and by people who don't
  function faRumors(C) {
    var st = C.st, F = st.fo, off = F && F.off; if (!off || off.stage !== 'fa') return;
    var pool = (F.pool || []).slice().sort(function (a, b) { return b.ovr - a.ovr; }).slice(0, 8), n = 0, FO = C.F;
    pool.forEach(function (p) {
      if (n >= 3) return;
      var offs = (off.offers[p.id] || []).slice(); if (!offs.length || p.ovr < 72) return;
      if (openRum(C.w, function (r) { return r.pid === p.id && r.k === 'fa'; }).length) return;
      var u = function (o) { try { return FO && FO.offerUtility ? FO.offerUtility(st, p, o) : o.amt; } catch (e) { return o.amt; } };
      offs.sort(function (a, b) { return u(b) - u(a); });
      var b = offs[0], s2 = offs[1], T = teamT(C, b.tid), O = s2 ? teamT(C, s2.tid) : null, gap = s2 ? (u(b) - u(s2)) / Math.max(1, Math.abs(u(b))) : 1;
      var M = { P: p.name, T: T.name, O: O ? O.name : '', amt: money(b.amt), yrs: b.yrs };
      if (O && (gap < 0.15 || (off.day || 1) < 2)) {   // too close to call: the insider reports who's in it, not who wins it
        var tos = offs.slice(0, 4).map(function (o) { return o.tid; }), nm = tos.map(function (id) { return 'the ' + teamT(C, id).name; });
        rumor(C, 'kaplan', fill('{P} has offers from {list}, sources tell HTV. No decision yet.', { P: p.name, list: nm.length > 1 ? nm.slice(0, -1).join(', ') + ' and ' + nm[nm.length - 1] : nm[0] }), { k: 'fa', pid: p.id, tos: tos, soft: 1 }, { mag: 1.3 });
        var o3 = offs[2], gap3 = o3 ? (u(s2) - u(o3)) / Math.max(1, Math.abs(u(s2))) : 1;
        if (gap3 >= 0.08 && C.R.chance(0.7)) rumor(C, 'okafor', fill('{P} is down to the {T} and the {O}, sources say. Both are at about {amt} a year.', M), { k: 'fa', pid: p.id, to: T.id, to2: O.id }, { dt: C.R.int(60, 300), mag: 1.2 });
      } else rumor(C, 'kaplan', line(C, 'rumfa', ['{P} is expected to sign with the {T}, sources tell HTV.{o2}', 'Sources: The {T} are the frontrunners for {P}. Their offer: {yrs} years at {amt} a year.'], Object.assign(M, { o2: O ? ' The ' + O.name + ' also made a strong push.' : '' })), { k: 'fa', pid: p.id, to: T.id }, { mag: 1.5 });
      n++;
      if (C.R.chance(0.6)) {
        var r0 = C.R.f(), rnd = r0 < 0.5 ? T : r0 < 0.82 ? teamT(C, C.R.pick(offs).tid) : C.R.pick(st.league.teams);
        if (rnd) rumor(C, C.R.pick(['leaks', 'intel']), fill('🚨 {P} TO THE {D}. DONE DEAL. 🚨', { P: p.name.toUpperCase(), D: rnd.name.toUpperCase() }), { k: 'fa', pid: p.id, to: rnd.id }, { dt: C.R.int(30, 500) });
      }
    });
    // you, on the market
    var mine = off.offers.me, P = st.player;
    if (off.mine && off.mine.fa && !off.mine.signed && mine && mine.length && !C.w.done['mfa:' + st.season + ':' + off.day]) {
      C.w.done['mfa:' + st.season + ':' + off.day] = 1;
      var list = mine.slice().sort(function (a, b) { return b.amt - a.amt; }).map(function (o) { return teamT(C, o.tid); }).filter(Boolean);
      if (list.length) post(C, 'kaplan', 'news', fill('{me} has drawn interest from {n} team{s}: {list}, sources tell HTV.', { me: P.name, n: list.length, s: list.length === 1 ? '' : 's', list: list.slice(0, 5).map(function (t) { return 'the ' + t.name; }).join(', ') }), { k: 'report', ab: ['me'], g: ['me', '#FreeAgency'], mag: 2 });
      var d = C.R.chance(0.5) ? list[0] : C.R.pick(st.league.teams);
      if (d && !openRum(C.w, function (r) { return r.pid === 'me' && r.k === 'fa'; }).length) rumor(C, 'leaks', fill('{me} to the {D} is happening 👀 Hearing it\'s close.', { me: P.name, D: d.name }), { k: 'fa', pid: 'me', to: d.id }, { dt: C.R.int(60, 400), mag: 1.6 });
    }
  }
  function offTradeRumors(C) {
    var cands = tradeCands(C).filter(function (c) { return !openRum(C.w, function (r) { return r.pid === c.p.id; }).length; }).slice(0, 2);
    cands.forEach(function (c, i) {
      if (i && !C.R.chance(0.5)) return;
      var d = C.R.pick(contenders(C, c.t.id)), m = { P: c.p.name, T: c.t.name, D: d ? d.name : '' };
      rumor(C, i ? C.R.pick(['leaks', 'intel']) : 'kaplan', i ? fill('🚨 {P} to the {D} is happening this summer. Book it. 🚨', m) : fill('The {T} are open to moving {P} this summer, sources say. Several teams have checked in.', m),
        i ? { k: 'trade', pid: c.p.id, tid: c.t.id, to: d ? d.id : null } : { k: 'trade', pid: c.p.id, tid: c.t.id, soft: 1 }, {});
    });
  }

  // ------------------------------------------------------------------ v29d: posting as you (Shine's revamp)
  // No limits on replying or posting, but the timeline notices. Too many replies between games and a fan calls you out;
  // too many posts and the replies tell you to go to practice, then a fan's "log off" outdoes your post. There's a hidden
  // ceiling of 10 posts a game. Followers you gain or lose this way grow with your fame. Haters are a new number
  // (st.player.haters): it doesn't do anything yet, it just counts.
  var POST_CAP = 10, POST_OK = 5, REPLY_OK = 6;
  function winQ(st) {
    var w = mem(st), k = winKey(st);
    if (!w.my.q || w.my.q.k !== k) w.my.q = { k: k, r: 0, c: 0 };
    return w.my.q;
  }
  function infl(st) { return 1 + Math.max(0, st.player.fame || 0) / 20; }   // fame inflation: 1x at 0 fame, 6x at 100
  function fx(st, o) {   // apply effects; returns the words the app shows
    var P = st.player, FO = FOM(), out = [], K = pace(st);   // v74: you post around every game, and there are 82 of them
    if (o.fans) { var d = Math.round(((P.fans || 0) * o.fans + (o.fans > 0 ? 40 : 0)) * K); P.fans = Math.max(0, Math.round((P.fans || 0) + d)); out.push((d >= 0 ? '+' : '') + bigNum(d) + ' followers'); }
    if (o.fansN) { var d2 = Math.round(o.fansN * infl(st) * K); P.fans = Math.max(0, Math.round((P.fans || 0) + d2)); out.push((d2 >= 0 ? '+' : '') + bigNum(d2) + ' followers'); }
    if (o.haters) { var hh = o.haters > 0 ? Math.ceil(o.haters * K) : Math.floor(o.haters * K); P.haters = Math.max(0, Math.round((P.haters || 0) + hh)); out.push((hh > 0 ? '+' : '') + hh + ' haters'); }
    if (o.fame && (K === 1 || u01('fame:' + mem(st).n + ':' + mem(st).salt) < Math.abs(o.fame) * K)) P.fame = clamp((P.fame || 0) + (K === 1 ? o.fame : o.fame > 0 ? 1 : -1), 0, 100);
    if (o.gm && FO && FO.relAdj) { FO.relAdj(st, 'gm', o.gm, o.why || 'Something you did on Tweeter', false, K); out.push(o.gm > 0 ? 'the front office noticed (good)' : 'the front office noticed'); }
    if (o.coach && FO && FO.relAdj) { FO.relAdj(st, 'coach', o.coach, o.why || 'Something you did on Tweeter', false, K); out.push(o.coach > 0 ? 'your coach liked that' : 'your coach noticed'); }
    if (o.host && st.dyn && st.dyn.me && st.dyn.me[o.host] != null) { st.dyn.me[o.host] = clamp(st.dyn.me[o.host] + o.hd, -2, 2); out.push(CAST[o.host].name.split(' ')[0] + (o.hd > 0 ? ' warmed up to you' : ' will remember that')); }
    if (o.heat) { var r = mem(st).riv[o.heat]; if (r) r.heat = (r.heat || 0) + 1; out.push('the rivalry heats up'); }
    return out.join(' · ');
  }
  function ord(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  // post one of these lines; if every one has been seen lately, make it new with a count
  function postFresh(C, a, cat, pool, o) {
    var sh = C.R.shuffle(pool);
    for (var i = 0; i < sh.length; i++) { var p = post(C, a, cat, sh[i], o); if (p) return p; }
    return post(C, a, cat, sh[0] + ' ' + ['😭😭', '(again)', '💀', '🙄'][C.R.int(0, 3)] + ' ' + (C.w.n % 97), o);
  }
  var LOUD_FANS = ['f:party', 'f:gripe', 'f:opt', 'f:panic', 'f:rivA', 'f:rivB', 'f:ruth', 'f:stan'];
  function fanFor(C) { var ids = LOUD_FANS.filter(function (id) { return !!acct(C.st, id); }); return ids.length ? C.R.pick(ids) : 'f:party'; }
  function famousLikes(st, R, k) { var P = st.player; return Math.round((180 + (P.fans || 2000) * 0.015 * k) * (0.8 + R.f() * 0.5) * infl(st)); }

  // too many replies in one stretch between games
  function replyCallout(st, q, at) {
    q.rw = 1;
    var w = mem(st), P = st.player, me = acct(st, 'me'), C = Batch(st, 'rcall:' + q.k, at + 6, at + 30); C.season = st.season; C.week = 0; C.opp = myT(C);
    var h = me.handle, fan = fanFor(C);
    var p = postFresh(C, fan, 'meme', ['@' + h + ' in the league and still messaging like he one of us 😭 gng dont you have a game',
      '@' + h + ' got a whole game coming up and he in the replies like it\'s his day off 😭 gng',
      'not @' + h + ' replying to everybody on the app 😭 bro is one of us fr. gng dont you have practice',
      '@' + h + ' really in my mentions like he don\'t have a jumper to fix 😭 gng go to the gym'], { dt: 0, k: 'fan', ab: ['me'], g: ['me'], mag: 1.4 });
    if (p) { reply(C, p, 'f:mestan', C.R.pick(['let him be one of us 😭', 'leave my guy alone he\'s just friendly', 'the people\'s champ fr']), { dt: 8 }); reply(C, p, 'tone', C.R.pick(['Young fella in the comments like it\'s 2 a.m. 😂😂', 'Somebody take this boy phone 😂']), { dt: 25 }); }
    commit(C);
    if (p) { p.l = Math.max(p.l, famousLikes(st, C.R, 1)); p.rt = Math.round(p.l * 0.2); }
    return 'A fan called you out for replying to everybody · ' + fx(st, { fansN: 50, haters: 20 });
  }
  // what happens after a post when you're posting a lot
  function overPost(st, q, mine) {
    if (q.c <= POST_OK) return '';
    var w = mem(st), me = acct(st, 'me'), C = Batch(st, 'opost:' + q.k + ':' + q.c, mine.at + 3, mine.at + 40), R = C.R; C.season = st.season; C.week = 0; C.opp = myT(C);
    if (q.pw && !q.en) {   // you were told. you kept going.
      q.en = 1;
      var p = postFresh(C, fanFor(C), 'meme', ['enough is enough log off 😭', '@' + me.handle + ' enough is enough. log off 😭', 'somebody take @' + me.handle + '\'s phone. enough is enough 😭 log off',
        'ENOUGH IS ENOUGH @' + me.handle + ' LOG OFF 😭😭'], { dt: 0, k: 'fan', ab: ['me'], g: ['me'], q: mine.id, mag: 1.4 });
      commit(C);
      if (p) { p.l = Math.max(Math.round((mine.l || 50) * (1.6 + R.f())), famousLikes(st, R, 1.2)); p.rt = Math.round(p.l * 0.25); }
      return 'A fan told you to log off, and it got more likes than your post · ' + fx(st, { fansN: -10, haters: 10 });
    }
    if (!R.chance(0.6)) { commit(C); return ''; }
    q.pw = 1;
    var n = ord(q.c);
    reply(C, mine, fanFor(C), R.pick(['yo this is like your ' + n + ' tweet of the day go to practice unc 😭', 'bro this your ' + n + ' tweet today 😭 go shoot some free throws unc',
      n + ' tweet of the day?? practice is that way unc 👉🏀😭', 'unc that\'s ' + n + ' tweet today. the gym misses you 😭']), { dt: 4 });
    commit(C);
    var r = mine.rep[mine.rep.length - 1]; if (r) r.l = famousLikes(st, R, 0.5);
    return 'Someone told you to go to practice · ' + fx(st, { fansN: 10, haters: 15 });
  }

  // ------------------------------------------------------------------ what you can post
  // grp: post (after a game, once), free (once you've posted about the game), pre (before tip-off), life (moves, contracts)
  var GROUPS = { post: 'After the game', free: 'Say something', pre: 'Before tip-off', life: 'Big moments' };
  function prompts(st) {
    var w = mem(st), P = st.player, S = SimM(), T = S.myTeam(st), out = [], s = st.season, L = w.my.last, mv = w.arc.moved, q = winQ(st);
    var R = mkRng(hash(w.salt + ':pr:' + q.k + ':' + q.c + ':' + w.n));
    var add = function (key, pool, k, grp, once) {
      if (once && w.my.pr[s + ':' + key]) return;
      var sh = R.shuffle(pool.filter(Boolean));
      for (var i = 0; i < sh.length; i++) if (!seenText(w, sh[i])) { out.push({ id: s + ':' + key + (once ? '' : ':' + q.c), txt: sh[i], k: k, grp: grp, key: key, once: once ? 1 : 0 }); return; }
    };
    var Tn = T.name, N = clean(T.name), go = '#Go' + N, GO = '#GO' + N.toUpperCase(), tag = teamTag(T), city = T.city;
    var mates = T.roster.slice().sort(function (a, b) { return b.ovr - a.ovr; }).slice(0, 8), m1 = R.pick(mates) || { name: 'somebody' }, m2 = R.pick(mates.filter(function (x) { return x !== m1; })) || m1;
    m1 = first(m1.name); m2 = first(m2.name);
    var co = T.coach ? sur(T.coach.name) : 'Coach';
    var pend = st.phase !== 'offseason' && L && L.key && +String(L.key).split(':')[0] === s && !w.my.pr[s + ':pg:' + L.key];
    // after the game
    if (pend) {
      var oT = S.team(st, L.opp), On = oT ? oT.name : 'them', pts = L.pts;
      if (L.win) {
        add('pg:' + L.key, ['Big team win tonight. Proud of this group. 🙏', 'God is good. W. 🙏', 'Couldn\'t do it without my guys. On to the next.', 'Team win. That\'s all that matters. ' + tag,
          'Blessed to do this with these guys. 🙏 ' + tag, 'Credit to the ' + On + '. Tough team. Big win for us.', 'Defense won us that one. Everybody ate. 🍽️',
          pts >= 20 ? pts + ' tonight, but it\'s all about the W. 🙏' : null, pts >= 20 ? 'My guys made it easy tonight. Grateful. 🙏' : null], 'humble', 'post', 1);
        add('pg:' + L.key, ['They really thought 😂 ' + tag, 'Light work. 😴 ' + tag, 'Somebody check on the ' + On + ' 😂', 'I told y\'all. Nobody listens. 🤫', 'Cooked. 🧑‍🍳 ' + tag,
          'Was that supposed to be hard? 😂', 'Me vs the ' + On + '? Not a fair fight.', 'Put some respect on it. 👑',
          pts ? pts + ' piece. Easy money. 💰' : null, pts >= 15 ? 'Dropped ' + pts + ' and didn\'t break a sweat 😂' : null, pts >= 15 ? pts + ' on \'em. Who\'s next? 😤' : null], 'bloat', 'post', 1);
      } else {
        add('pg:' + L.key, ['That one\'s on me. We\'ll be better.', 'Put that loss on me. We bounce back.', 'Tough one. I\'ll be better for my guys.', 'On me. Back to work tomorrow.'], 'onme', 'post', 1);
        if (pts != null && pts < 10) add('pg:' + L.key, ['Quiet night. Back in the gym tomorrow.', 'Not my night. Won\'t happen twice.', 'Bad one. Already watching the film.'], 'quiet', 'post', 1);
        else add('pg:' + L.key, ['Learn from it and move on. Next game.', 'Short memory. On to the next one.', 'Losses teach. Back at it tomorrow.'], 'moveon', 'post', 1);
      }
    }
    // say something (once you've posted about the game)
    if (!pend) {
      add('laugh', ['Who keeps letting ' + m1 + ' pick the plane music 😭', 'Our trainer said "hydrate" and walked away like he cured something',
        'Me trying to remember the play Coach ' + co + ' drew up in the timeout: 🧍', m1 + ' just asked if the moon is a planet. We have a game in 2 days.',
        'Hotel wifi so bad I had to read a book. A whole book. 😭', 'If you see me at the airport, no you didn\'t', m1 + ' fell asleep on the bus with his mouth open. Pictures available upon request 📸',
        'Lost to ' + m2 + ' in 2K and he hasn\'t stopped talking. Pray for me.', 'Coach ' + co + ' said "run it back" and my legs filed a complaint 😭',
        'Team-building day. ' + m1 + ' cheated at trust falls.', 'Accidentally wore ' + m2 + '\'s shorts to practice. They were too short. He\'s mad about it.',
        'Me: going to bed early. Also me at 3am: shark documentary 🦈', 'My mom texted "good game" in the first quarter. Mom it was 4-2.',
        'Somebody in this locker room keeps stealing my socks and I WILL find out who', 'Ice bath said 50 degrees. My body said lie.',
        'Film session got so quiet you could hear ' + m2 + ' chewing. Sir.', 'Team chef asked if I wanted vegetables. Respectfully. No.',
        m2 + ' asked the hotel for a wake-up call and then slept through it. Twice.', 'Coach ' + co + ' just learned what "no cap" means. We are not ready.'], 'laugh', 'free');
      add('mood', ['Hotel room. Room service. Film. Repeat. #mood', 'Can\'t sleep after games. Anybody else? #mood', 'Rainy day in ' + city + '. Coffee and film. ☕ #mood',
        'Missing home a little today. #mood', 'Grateful. Tired. Hungry. #mood', 'Late-night shots alone in the gym hit different. #mood', 'Sunday. Family, food, nap. 🙏 #mood',
        'Somebody recommend a show. I finished everything. #mood', 'Need a vacation and I haven\'t had a vacation. #mood', 'Headphones in. World off. 🎧 #mood',
        'Best wings of my life just now in ' + city + '. #mood', 'Thinking about my first hoop. Rusty rim, no net. Look at us now. #mood', 'Body sore, spirit good. #mood', 'Plane delayed again ✈️ #mood'], 'mood', 'free');
      var hts = hotTakes(st, T);
      if (hts.length) { var ht = hts[R.int(0, hts.length - 1)]; if (!seenText(w, ht.t)) out.push({ id: s + ':ht:' + q.c, txt: ht.t, k: 'hot', grp: 'free', key: 'ht', ht: ht }); else { var h2 = hts.filter(function (x) { return !seenText(w, x.t); })[0]; if (h2) out.push({ id: s + ':ht:' + q.c, txt: h2.t, k: 'hot', grp: 'free', key: 'ht', ht: h2 }); } }
    }
    // before tip-off
    var g = st.phase !== 'offseason' ? S.nextGame(st) : null;
    if (g && g.opp) {
      var On2 = g.opp.name, home = g.home;
      add('sup', home ? ['Pop out tonight for the ' + Tn + ' vs the ' + On2 + '! ' + go, 'Pull up tonight! ' + Tn + ' vs ' + On2 + '. Let\'s get it loud. ' + go,
        city + ', we need you tonight! ' + Tn + ' vs ' + On2 + ' 📣 ' + go, 'Pop out for ' + Tn + ' vs ' + On2 + '! Wear your colors 💪 ' + go, 'Home game tonight vs the ' + On2 + '. Bring the noise! ' + go]
        : ['Road game tonight at the ' + On2 + '. Watch party energy only! ' + go, 'Tune in tonight! ' + Tn + ' at ' + On2 + '. ' + go, 'Behind enemy lines tonight vs the ' + On2 + '. Rock with us! ' + go,
          'We\'re in ' + g.opp.city + ' tonight. Turn it on and get loud at home! ' + go], 'support', 'pre');
      add('hype', ['GAME DAY BABY LETS GO ' + GO, 'GAME DAY!!! LETS GOOOO ' + GO + ' 🔥🔥', 'IT\'S GAME DAY. ' + On2.toUpperCase() + ' YOU KNOW WHAT IT IS 😤 ' + GO, 'GAME DAY BABY 🗣️🗣️ ' + GO,
        'WE OUTSIDE TONIGHT. GAME DAY. ' + GO, 'GAME DAY GAME DAY GAME DAY ' + GO + ' 🔥'], 'hype', 'pre');
      add('myst', ['.', '…', 'hm.', '🤐', '👀', '🕊️', 'interesting.', '..', '🧩', '⏳', 'soon.'], 'myst', 'pre');
    }
    // big moments
    if (mv && mv.s >= s - 1 && mv.from && mv.from !== P.teamId) {
      var xT = S.team(st, mv.from);
      if (xT) add('mv:' + mv.n, ['Thank you ' + xT.city + '. Forever grateful. 🙏', xT.city + ', you made me who I am. Thank you. 🙏'], 'thanks', 'life', 1);
      add('mv2:' + mv.n, ['New city. Same grind. ' + tag, 'Let\'s get to work, ' + city + '. ' + tag], 'newcity', 'life', 1);
    }
    var c = P.contract, cn = w.arc.ctNew;
    if (c && cn && cn.s >= s - 1 && cn.ck === w.arc.ck && !c.rookie) add('ct:' + cn.ck, ['Blessed. Thank you ' + city + '. Let\'s get to work. 🙏', 'Signed. Grateful. Now let\'s win. ' + tag], 'signed', 'life', 1);
    if (st.phase === 'offseason') add('summer:' + (st.fo && st.fo.off ? st.fo.off.stage : ''), ['Summer work. 🦾', 'Nobody watching. Good. 🦾', 'Added something this summer. You\'ll see.', 'Two-a-days. Different this year.'], 'summer', 'life', 1);
    return out;
  }
  // hot takes about the real league; who on the DYNAMITE desk will have something to say
  function hotTakes(st, T) {
    var S = SimM(), out = [], rows = S.standings(st) || [];
    var best = rows.filter(function (r) { return r.team.id !== T.id && (r.w + r.l) >= 3; })[0];
    if (best) out.push({ k: 'team', tid: best.team.id, t: 'Hot take: the ' + best.team.name + ' are ' + best.w + '-' + best.l + ' and they\'re still frauds. Watch.' });
    var top = (S.leagueLeaders(st) || []).filter(function (x) { return !x.player.isMe && x.team && x.team.id !== T.id && x.rank <= 10; });
    if (top.length) { var x = top[hash(st.season + ':' + mem(st).n) % top.length]; out.push({ k: 'player', pid: x.player.id, n: x.player.name, t: 'Hot take: ' + x.player.name + ' is not a top 10 player. Not even close.' }); }
    out.push({ k: 'mine', t: 'Hot take: the ' + T.name + ' are winning it all this year. Screenshot this.' });
    out.push({ k: 'tripp', t: 'Hot take: Tripp Langley has never watched a full basketball game in his life.' });
    out.push({ k: 'duke', t: 'Hot take: Duke Pruitt\'s barbecue is overrated. Somebody had to say it.' });
    ['Hot take: the mid-range is the prettiest shot in basketball.', 'Hot take: the All-Star game should be one-on-one. Winner gets a car.', 'Hot take: 4-point line. Do it. Cowards.',
      'Hot take: headbands make you 10% better. Science.', 'Hot take: free throws are the hardest shot in basketball and nobody respects it.', 'Hot take: overtime should be first to 7.']
      .forEach(function (t) { out.push({ k: t.indexOf('mid-range') >= 0 ? 'mid' : 'hoops', t: t }); });
    return out;
  }
  function compose(st, pid) {
    var w = mem(st), list = prompts(st), pr = list.filter(function (x) { return x.id === pid; })[0]; if (!pr) return null;
    var q = winQ(st);
    if (q.c >= POST_CAP) return { blocked: 'Your phone is at 1%. Go to practice. 🔋' };
    var P = st.player, T = myT({ S: SimM(), st: st }), C = Batch(st, 'me:' + pr.id + ':' + w.n, w.now + 1, w.now + 2); C.season = st.season; C.week = 0; C.opp = T;
    var p = post(C, 'me', 'ana', pr.txt, { at: w.now + 1, k: 'me', ab: ['me'], g: ['me'], mag: 1 + Math.min(3, (P.fame || 0) / 30) });
    if (!p) return null;
    q.c++;
    if (pr.once) w.my.pr[pr.id] = 1;
    if (pr.grp === 'post') w.my.pr[st.season + ':pg:' + w.my.last.key] = 1;
    var o = { fans: 0.006 }, M = { me: P.name, P: sur(P.name) }, R = C.R;
    var mate = T.roster.filter(function (x) { return hasAcct(x); }).sort(function (a, b) { return b.ovr - a.ovr; })[0];
    if (R.chance(0.7)) reply(C, p, 'f:mestan', R.pick(['🐐🐐🐐', 'HIM.', 'turn notifs on for this man', 'we ride at dawn 🫡', 'my favorite player fr']), { dt: 2 });
    var k = pr.k, haters = 0;
    if (k === 'humble') { o = { fans: 0.005, coach: q.c === 1 ? 0.3 : 0, why: 'Kept it humble after a win' }; if (mate) reply(C, p, 'p:' + mate.id, R.pick(['💪💪', 'that\'s my guy 🤝', 'together 🙏'])); }
    if (k === 'bloat') { o = { fans: 0.012, fame: 0.4 }; haters = 8; reply(C, p, R.pick(['tone', 'f:party']), R.pick(['Young fella eatin\'. 🍽️ and TALKIN\'. 😂', 'he said it with his CHEST 😂'])); reply(C, p, 'f:hater', R.pick(['one good game and he thinks he\'s him 🙄', 'humble yourself before you get humbled', 'screenshotting this for when you lose'])); }
    if (k === 'onme') { o = { coach: 1, fans: 0.004, why: 'Took the blame for a loss in public' }; if (mate) reply(C, p, 'p:' + mate.id, 'Nah we all in this together. 🤝'); }
    if (k === 'quiet') { o = { coach: 0.4, why: 'Owned a quiet night' }; reply(C, p, 'f:hater', 'Quiet night? Quiet career.'); }
    if (k === 'moveon') { o = { fans: 0.003 }; }
    if (k === 'thanks') { o = { fans: 0.01, fame: 0.3 }; reply(C, p, 'f:ruth', 'We\'ll miss you sweetheart. Eat something. 💛'); }
    if (k === 'newcity') { o = { fans: 0.008, coach: 0.5, why: 'Embraced the new city' }; reply(C, p, 't:' + T.id, 'Welcome home. 🤝'); }
    if (k === 'signed') { o = { fans: 0.006, gm: 1, why: 'Thanked the city after signing' }; reply(C, p, 't:' + T.id, '🤝 Let\'s work.'); }
    if (k === 'summer') { o = { fans: 0.004, fame: 0.2 }; reply(C, p, 'dorsey', 'That\'s what I like to see.'); }
    if (k === 'support') { o = { fans: 0.004 }; reply(C, p, 't:' + T.id, R.pick(['See you there. 🔥', '📣📣📣', 'Let\'s get it loud.'])); }
    if (k === 'hype') {
      o = { fans: 0.006 };
      var gk = winKey(st); if (!w.my.hype || w.my.hype.gk !== gk) w.my.hype = { gk: gk, p: p };
      reply(C, p, 'f:party', R.pick(['LETS GOOOOO 🗣️🗣️', 'ENERGY!!! 🔥🔥', 'WE OUTSIDE']));
    }
    if (k === 'myst') {
      var first1 = C_once(w, 'myst:' + q.k);
      o = { fans: 0.012, fame: 0.2, gm: first1 ? -1.5 : 0, why: 'Posted something cryptic' };
      reply(C, p, 'f:panic', R.pick(['WHAT DOES THIS MEAN. IS HE LEAVING. SOMEBODY TELL ME', 'why is he posting periods. WHY IS HE POSTING PERIODS', 'I can\'t take this. explain.']));
      if (R.chance(0.6)) reply(C, p, 'tripp', R.pick(['he\'s leaving. or he dropped his phone. 50/50', 'reading this as a trade request. respectfully.']));
      if (first1) {
        post(C, 'leaks', 'rum', fill(R.pick(['{me} posting "{t}" right now is NOT a coincidence. Something is going on in {c}. 👀', 'Hearing {me}\'s camp is "frustrated." That "{t}" post says the rest. 👀']), Object.assign(M, { c: T.city, t: pr.txt })), { at: w.now + 30, k: 'rumor', ab: ['me', 't:' + T.id], g: ['me'], x: { rumor: 1 }, mag: 1.6 });
        if (R.chance(0.6)) post(C, R.pick(['intel', 'tmt']), 'rum', fill(R.pick(['Sources: {me} has asked those close to him about other situations around the league. Developing.', 'Don\'t sleep on the {me} cryptic posts. League people are paying attention. 🕵️']), M), { at: w.now + 70, k: 'rumor', ab: ['me', 't:' + T.id], g: ['me'], x: { rumor: 1 }, mag: 1.4 });
      }
    }
    if (k === 'laugh') {
      o = { fans: 0.008, gm: -0.4, why: 'Joking around on Tweeter' };
      if (mate && R.chance(0.6)) reply(C, p, 'p:' + mate.id, R.pick(['😂😂😂', 'why would you tell them that 💀', 'I\'m crying', 'not on the internet bro 😭']));
      reply(C, p, fanFor(C), R.pick(['💀💀💀', 'he\'s so unserious I love him', 'funniest player in the league no debate', 'I can\'t with this man 😭']));
    }
    if (k === 'mood') {
      o = { fans: 0.004 };
      if (R.chance(0.4)) {
        var amt = P.contract && P.contract.amt ? (P.contract.amt >= 10000 ? 'eight figures' : 'millions') : null;   // v35: fans guess too
        reply(C, p, R.pick(['f:hater', 'f:gripe']), R.pick(['millionaire btw 🤡', 'must be rough 🤡 (millionaire)', 'sir you get paid to play basketball 🤡', amt ? 'bro makes ' + amt + ' a year and he\'s tired 🤡' : 'the struggle (multimillionaire) 🤡']));
        haters += 8;
      } else reply(C, p, 'f:ruth', R.pick(['Get some rest sweetheart 💛', 'Proud of you. Eat a vegetable.', 'Call your mother. 💛']));
    }
    if (k === 'hot') {
      var ht = pr.ht || {};
      o = { fans: 0.016, fame: 0.4 }; haters += 10;
      var who = [];
      if (ht.k === 'team') { var X = SimM().team(st, ht.tid); who = [['deac', 0.6, 'Respectfully, the ' + (X ? X.name : 'team') + ' are not frauds. That\'s arithmetic. We\'ll discuss it on the show.'], ['tripp', 0.5, 'finally someone with courage. i\'ve had them as frauds since october (i had them winning the title in october)']]; if (X) reply(C, p, 't:' + X.id, R.pick(['📈', 'See you soon. 🙂', 'Scoreboard.'])); }
      else if (ht.k === 'player') { who = [['tone', 0.75, 'Young fella said WHAT about ' + ht.n + '?? 😂😂 We talkin\' bout this on the show.'], ['deac', 0.35, ht.n + ' is a top 10 player and I\'ll say it to your face. Respectfully. On the show.']]; var tp = findAnyP(st, ht.pid); if (tp && hasAcct(tp) && R.chance(0.55)) reply(C, p, 'p:' + tp.id, R.pick(['👀', 'noted.', 'see you soon.', 'ok.'])); }
      else if (ht.k === 'mine') who = [['duke', 0.6, 'I like it, son! Lock it in the vault! 🔒'], ['deac', 0.4, 'Bold. I respect bold. I do not respect wrong. We\'ll see.']];
      else if (ht.k === 'tripp') who = [['tripp', 0.95, 'i have watched 4,112 full games. i keep a spreadsheet. it has a tab about you now.'], ['tone', 0.6, '😂😂😂 HE CAUGHT A STRAY']];
      else if (ht.k === 'duke') who = [['duke', 0.95, 'Now hold on just a minute. You come down to my smoker and say that to my face, son. 🔥'], ['tone', 0.6, 'NAH not the brisket 😂😂']];
      else if (ht.k === 'mid') who = [['duke', 0.8, 'Son, I LIVED in the mid-range. Paid my mortgage from there. Finally somebody said it.'], ['tripp', 0.4, 'the data says no. my heart says yes. i\'m conflicted.']];
      else who = [[R.pick(['tripp', 'deac', 'tone']), 0.65, null]];
      var HOT_RX = { tripp: 'agree. actually disagree. actually i need to see the data', deac: 'Wrong. But I admire the conviction.', tone: 'This the kind of take I came on this app for 😂🔥', duke: 'Ha! Lock it in the vault!' };
      var said = [];
      who.forEach(function (x) { if (R.chance(x[1])) { reply(C, p, x[0], x[2] || HOT_RX[x[0]], { dt: R.int(10, 60) }); said.push(x[0]); } });
      reply(C, p, 'f:hater', R.pick(['worst take I\'ve ever read', 'log off', 'this why you\'re not an All-Star', 'ratio']));
      w.my.ht = { t: pr.txt, k: ht.k || 'hoops', n: ht.n || null, tid: ht.tid || null, at: p.at, said: said };
    }
    crowdFill(C, p, crowdTarget(st) + R.int(0, 4), KIND_CROWD[k] || 'pos');   // v34: the replies fill up
    commit(C);
    p.mine = 1;
    if (k === 'hot' && w.my.ht) { w.my.ht.id = p.id; w.my.ht.l = p.l; }
    if (w.my.hype && w.my.hype.p) { w.my.hype.id = w.my.hype.p.id; delete w.my.hype.p; }
    if (haters) o.haters = haters;
    var eff = fx(st, o);
    var more = overPost(st, q, p);
    if (more) eff = eff ? eff + ' · ' + more : more;
    w.my.ax.unshift({ k: 'post', id: p.id, fx: eff, at: p.at }); w.my.ax.length = Math.min(w.my.ax.length, 12);
    return { post: p, fx: eff };
  }
  // your GAME DAY post, after the game: clowned on a loss, a quiet bump on a win (shown next time you open the app)
  function hypeResult(st, night) {
    var w = mem(st), h = w.my.hype; if (!h || h.gk !== night.key || h.done) return;
    h.done = 1;
    var hp = byId(w, h.id), win = night.my.sa > night.my.sb;
    if (win) {
      var P = st.player, gain = Math.round(((P.fans || 0) * 0.008 + 60) * (0.8 + u01(night.key + w.salt) * 0.5) * (night.po ? 1 : pace(st)));
      P.fans = Math.round((P.fans || 0) + gain);
      w.my.notice = { t: '+' + bigNum(gain) + ' followers since your GAME DAY post 📈', at: w.now };
      return;
    }
    var C = Batch(st, 'hypeL:' + night.key, w.now + 20, w.now + 200), T = myT(C), O = SimM().team(st, night.my.b); C.season = st.season; C.week = 0; C.opp = O || T;
    var sc = night.my.sa + '-' + night.my.sb, txt = hp ? hp.t : 'GAME DAY BABY';
    var p = postFresh(C, C.R.pick(['memes', 'bench']), 'meme', ['"' + txt + '" 🤡 Final: ' + sc + '.', 'He really posted "' + txt + '" this morning 😭 Lost ' + sc + '.', 'Game day came. Game day went. ' + sc + ' 🤡'],
      { k: 'meme', ab: ['me'], g: ['me'], q: hp ? hp.id : null, mag: 1.6 });
    if (p) { reply(C, p, 'f:hater', C.R.pick(['GAME DAY BABY 🤡🤡', 'should\'ve stayed off the app', 'he\'s so quiet now']), { dt: 6 }); if (O) reply(C, p, 't:' + O.id, C.R.pick(['🤫', 'Game day indeed. 🙂', 'Thanks for the hype. 🙂'])); }
    if (hp) reply(C, hp, 'f:gripe', C.R.pick(['aged like milk 🥛', 'not so game day now huh', 'delete this']), { dt: 0 });
    commit(C);
    var lost = Math.round((20 + C.R.int(0, 25)) * infl(st) * (night.po ? 1 : pace(st)));
    st.player.fans = Math.max(0, Math.round((st.player.fans || 0) - lost));
  }
  function takeNotice(st) { var w = mem(st), n = w.my.notice; if (n) delete w.my.notice; return n ? n.t : null; }

  // ------------------------------------------------------------------ quiet days: the feed between games
  // A pregame batch fills the time since the last game: personalities being themselves, real numbers, your team's game-day
  // post, Larry's lock, rumors as the deadline gets close. Written once per game (keyed), never re-rolled on reopen.
  function preGame(st) {
    var S = SimM(), g = S.nextGame ? S.nextGame(st) : null; if (!g || !g.opp) return 0;
    var w = mem(st), key = st.season + ':' + st.phase + ':' + g.week, bk = 'pre:' + key;
    if (w.done[bk]) return 0;
    w.done[bk] = 1;
    var gt = gameTime(st.season, g.week, st), t0 = g.week > 1 ? gameTime(st.season, g.week - 1, st) + 400 : seasonStart(st.season) + DAY;
    t0 = Math.max(t0, w.now + 5); if (t0 > gt - 120) t0 = gt - 600;
    var C = Batch(st, bk, t0, gt - 40);
    C.gameAt = gt; C.season = st.season; C.week = g.week; C.opp = g.opp; C.home = g.home; C.po = st.phase === 'playoffs';
    var M = myT(C);
    try { gameDay(C, M, g); } catch (e) { warn(e); }
    try { teamDay(C, g); } catch (e) { warn(e); }   // v32: and every other team on tonight's slate
    try { larryLock(C); } catch (e) { warn(e); }
    try { trippsTake(C, key); } catch (e) { warn(e); }
    try { rivalHype(C); } catch (e) { warn(e); }
    if (!C.po) { try { rumorTick(C, g.week); } catch (e) { warn(e); } }
    try { deadlineDay(C, g.week); } catch (e) { warn(e); }
    try { fillerDay(C, C.po ? 3 : C.R.int(4, 6)); } catch (e) { warn(e); }
    try { leagueChatter(C); } catch (e) { warn(e); }   // v32: the league's players, being themselves
    try { dynClips(C, 'epPost'); } catch (e) { warn(e); }   // v32: and the funny bits of last night's debrief
    try { logPosts(C); } catch (e) { warn(e); }
    try { newsPosts(C); } catch (e) { warn(e); }
    try { careerDiff(C); } catch (e) { warn(e); }
    try { enPosts(C); } catch (e) { warn(e); }   // v31 endorsements
    try { threads(C); } catch (e) { warn(e); }
    return commit(C).length;
  }
  function gameDay(C, M, g) {
    var st = C.st, P = st.player, opp = g.opp, home = g.home, tag = teamTag(M);
    var mp = { Name: M.name, opp: opp.name, city: (home ? M : opp).city, time: '7:30 PM', tag: tag, rec: recStr(C, M.id), orec: recStr(C, opp.id), me: P.name, lab: C.po ? poLab(st) + (g.series && g.series.need > 1 ? ', GAME ' + g.series.game : '') : '' };
    mp.stakes = C.po ? poStakes(g.series, M.name, opp.name) : '';
    var pool = C.po ? ['{lab}. {Name} vs. {opp}. {stakes} {tag} 🚨', '{lab} GAME DAY. {stakes} Everything on it. {tag}']
      : home ? ['GAME DAY. {opp} in town, {time}. {tag}', 'Home tonight. {Name} vs. {opp}, {time}. Be loud. {tag}', 'We\'re back home. {opp} at {time}. {rec} and counting. {tag}']
        : ['On the road in {city} tonight. {time} tip. {tag}', 'GAME DAY ✈️ {Name} at {opp}. {time}. {tag}', 'Road trip continues: {opp}, {time}. {tag}'];
    post(C, 't:' + M.id, 'news', line(C, 't:' + M.id + ':gd', pool, mp), { rx: { k: 'gameday', w: M.id, l: opp.id, g: [home ? 'home' : 'away'] }, at: C.gameAt - C.R.int(240, 420), k: 'team', ab: ['t:' + M.id], g: ['t:' + M.id] });
    if (C.po) post(C, 'league', 'news', fill(C.st.playoff && C.st.playoff.round === 4 ? 'The Hardwood League Finals, Game {n}: {a} vs. {b} tonight. {stakes} 🏆' : C.st.playoff && C.st.playoff.round === 0 ? 'Play-in tonight: {a} vs. {b}. {stakes} 🏆' : '{lab}: {a} vs. {b} tonight. {stakes} 🏆',
      { a: M.city + ' ' + M.name, b: opp.city + ' ' + opp.name, n: g.series ? g.series.game : 1, stakes: mp.stakes, lab: mp.lab.charAt(0) + mp.lab.slice(1).toLowerCase().replace(/^he /, 'he ').replace(/conference/g, 'Conference') }), { rx: 'preview', at: C.gameAt - 600, k: 'official', ab: ['t:' + M.id, 't:' + opp.id], g: ['#Playoffs'], mag: 1.6 });
  }
  function ttCard(t) { return t.k === 'totU' ? t.tn + ' under ' + t.n + ' total points' : t.k === 'totO' ? t.tn + ', ' + t.n + ' total points or more' : t.k === 'shut' ? 'the ' + t.tn + ' under ' + t.n + ' points' : t.k === 'dog' ? (t.tn || 'the underdog') + ' by ten or more' : t.k === 'under' ? t.pn + ' under ' + t.n : t.k === 'meOver' ? t.pn + ' scores ' + t.n + ' or more' : t.pn + ' under ' + t.n; }
  function trippsTake(C, key) {
    var pre = C.st.dyn && C.st.dyn.pre; if (!pre || pre.key !== key || !pre.tt) return;
    var tr = (C.st.dyn.gag && C.st.dyn.gag.tt) || [0, 0];
    post(C, 'tripp', 'ana', line(C, 'tripp:tt', ['TRIPP\'S TAKE tonight: {c}. write it down. ({w}-{l} this year, which proves nothing)', 'TRIPP\'S TAKE: {c}. you heard it on DYNAMITE first', 'tonight\'s Tripp\'s Take: {c}. they laughed at the desk. they always laugh at the desk'],
      { c: ttCard(pre.tt), w: tr[0], l: tr[1] }), { at: C.gameAt - C.R.int(60, 150), k: 'take', rx: 'pick', g: ['#TrippsTake'] });
  }
  function rivalHype(C) {
    var oppT = C.opp, r = null, id;
    for (id in C.w.riv) { var x = C.w.riv[id]; if (x.on && x.tid === oppT.id) { r = x; r.id = id; break; } }
    if (!r) return;
    var P = C.st.player, M = { me: P.name, h: r.nm, n: r.n + 1, w: r.w, l: r.l, tag: r.tag || '' };
    post(C, 'htv', 'news', line(C, 'htv:riv', ['Tonight: {me} vs. {h}, round {n}. Series {w}-{l}. {tag}', '{me}. {h}. Again. Meeting #{n} tonight. {tag} 🍿'], M), { rx: 'preview', at: C.gameAt - C.R.int(200, 320), k: 'final', ab: ['me', 'p:' + id], g: [r.tag || 'me'], mag: 1.3 });
    if (C.R.chance(0.6)) post(C, 'f:hater', 'ana', line(C, 'hater:riv', ['{h} about to cook {me} again. I already know.', 'Can\'t wait for {h} to remind everybody who the better player is tonight.'], M), { rx: 'me_down', k: 'fan', ab: ['me', 'p:' + id], g: [r.tag || 'me'] });
  }
  function deadlineDay(C, week) {
    var dl = C.F && C.F.deadlineWeek ? C.F.deadlineWeek(C.st) : 14;
    if (C.po || week !== dl) return;
    post(C, 'kaplan', 'news', 'Trade deadline day. Phones on. I\'ll have everything as it happens. 📲', { at: C.gameAt - 660, k: 'report', g: ['#TradeDeadline'], mag: 1.5 });
    post(C, 'leaks', 'rum', '🚨 DEADLINE DAY 🚨 Turn notifications on. Something BIG is coming. (We don\'t know what.)', { rx: 'deadline', at: C.gameAt - 600, k: 'rumor', g: ['#TradeDeadline'] });
    post(C, 'duke', 'ana', dukeSay(C, ['Trade deadline today. In my day we got traded by a phone call to the hotel lobby.'], { city: myT(C).city }), { at: C.gameAt - 500, k: 'take', g: ['#TradeDeadline'] });
  }

  // the personality filler. Each generator writes at most a post (and its replies) and says whether it did.
  function fillerDay(C, budget) {
    var gens = [dukeDay, toneDay, deacDay, eliDay, steeleDay, dorseyDay, trippDebate, playerDay, playerDay, fanDay, fanDay, memeDay, raeDay, maveDay, oldDay];
    gens = C.R.shuffle(gens);
    var n0 = C.out.length;
    for (var i = 0; i < gens.length && C.out.length - n0 < budget; i++) { try { gens[i](C); } catch (e) { warn(e); } }
  }
  function leaders(C, k, n) { try { return C.S.statLeaders(C.st, k, n) || []; } catch (e) { return []; } }
  function lp(C, x) { return x.isMe ? 'me' : 'p:' + x.id; }
  function dukeDay(C) {
    var t = myT(C), mp = { city: C.R.chance(0.5) ? t.city : C.opp.city, T: C.R.pick(C.st.league.teams).name };
    if (C.R.chance(0.45)) post(C, 'duke', 'ana', line(C, 'duke:off', DUKE_OFF, mp), { k: 'take' });
    else post(C, 'duke', 'ana', dukeSay(C, ['Lotta ball on tonight.', 'I like the {T} tonight. Don\'t ask me why', 'Been watchin\' film all mornin\'', 'Young fellas don\'t box out no more', 'Big night in the league tonight'], mp), { k: 'take' });
    return true;
  }
  function toneDay(C) {
    var L = leaders(C, 'pts', 6), x = L.length ? C.R.pick(L) : null;
    var pool = ['Back in my day we ran through screens. Now they run through the group chat 😂', 'Young fellas need to stop postin\' workouts and start postin\' buckets. I\'m bein\' real.',
      'Unc hit the gym this mornin\'. Unc also hit the snack table after. Balance. 💯', 'Somebody tell these young boys a mid-range jumper ain\'t illegal. Look it up.',
      'Four rings. 💍💍💍💍 Just remindin\' the timeline. Somebody on here forgot.', 'I don\'t do kids\' menu takes. I do grown-man basketball. Big difference.'];
    if (x) pool = pool.concat(['{P} is HIM. {v} a night. I said what I said. 🔥', '{P} cookin\' everybody this year. {v} a game. Unc approves. 🍳']);
    var tx = line(C, 'tone:day', pool, x ? { P: x.name, v: f1(x.val) } : {});
    post(C, 'tone', 'ana', tx, { k: 'take', ab: x && tx.indexOf(x.name) >= 0 ? [lp(C, x)] : null });
    return true;
  }
  function deacDay(C) {
    var L = leaders(C, 'pts', 30); if (L.length < 8 || !C.R.chance(0.6)) return false;
    var said = C.w.arc.deac = (C.w.arc.deac || []).slice(-8), fresh = function (id) { return said.indexOf(id) < 0; };
    var under = L.filter(function (x) { if (x.isMe || !fresh(x.id)) return false; var p = findP(C, x.id); return p && !p.superstar && !p.star; })[0];
    var rep = L.slice().reverse().map(function (x) { return x.isMe || !fresh(x.id) ? null : findP(C, x.id); }).filter(function (p) { return p && p.superstar; })[0];
    if (under) said.push(under.id); if (rep) said.push(rep.id);
    if (under && C.R.chance(0.6)) {
      var p = findP(C, under.id), a = avg(C, p), t = teamOf(C.st, p.id);
      post(C, 'deac', 'ana', line(C, 'deac:under', ['Nobody is talking about {P}. {v} a night for the {T}. That is not a role player. That is a problem, and the league hasn\'t noticed yet.', 'Underrated, and I mean it: {P}. {v} points, {r} rebounds, {a} assists. Put some respect on it before everybody else does.'],
        { P: p.name, v: f1(under.val), T: t ? t.name : '', r: a ? f1(a.reb) : '?', a: a ? f1(a.ast) : '?' }), { rx: 'praise', k: 'take', ab: ['p:' + p.id] });
      return true;
    }
    if (rep) {
      var a2 = avg(C, rep); if (!a2) return false;
      post(C, 'deac', 'ana', line(C, 'deac:rep', ['{P} has the reputation. This season, {v}, {r} and {a}, he has been good, not great. Reputation is a lagging indicator.', 'I\'m going to say it. {P} is living on last year\'s résumé. {v} a night. Good. Not what we\'ve been told.'],
        { P: rep.name, v: f1(a2.pts), r: f1(a2.reb), a: f1(a2.ast) }), { rx: 'overrated', k: 'take', ab: ['p:' + rep.id], mag: 1.2 });
      return true;
    }
    return false;
  }
  function eliDay(C) {
    var P = leaders(C, 'pts', 3), R = leaders(C, 'reb', 1), A = leaders(C, 'ast', 1); if (!P.length || !R.length || !A.length) return false;
    var nm = function (x) { return x.isMe ? C.st.player.name : x.name; };
    post(C, 'eli', 'ana', fill('League leaders through {g} games 📊\nPTS: {p1} {v1}, {p2} {v2}, {p3} {v3}\nREB: {r} {rv}\nAST: {a} {av}', { g: P[0].g, p1: nm(P[0]), v1: f1(P[0].val), p2: P[1] ? nm(P[1]) : '-', v2: P[1] ? f1(P[1].val) : '', p3: P[2] ? nm(P[2]) : '-', v3: P[2] ? f1(P[2].val) : '', r: nm(R[0]), rv: f1(R[0].val), a: nm(A[0]), av: f1(A[0].val) }),
      { k: 'take', g: ['#StatLeaders'], ab: P.map(function (x) { return lp(C, x); }) });
    return true;
  }
  // Steele's top 5: real numbers, a changing list, receipts he'd rather you forgot
  function steeleDay(C) {
    var a = C.w.arc.st5 = C.w.arc.st5 || { list: [], wk: -9, s: 0 };
    if (a.s === C.season && C.week - a.wk < 5) return false;
    var L = leaders(C, 'pts', 25); if (L.length < 6) return false;
    var sc = L.map(function (x) { var p = x.isMe ? null : findP(C, x.id), o = x.isMe ? C.S.ovr(C.st.player) : p ? p.ovr : 60; return { x: x, s: o + x.val * 0.7 + (C.R.f() * 6) }; }).sort(function (q, r) { return r.s - q.s; }).slice(0, 5);
    var ids = sc.map(function (y) { return y.x.isMe ? 'me' : y.x.id; }), nm = function (y) { return y.x.isMe ? C.st.player.name : y.x.name; };
    var out = a.s === C.season ? a.list.filter(function (id) { return ids.indexOf(id) < 0; }) : [];
    var rows = sc.map(function (y, i) { return (i + 1) + '. ' + nm(y); }).join('\n');
    var p = post(C, 'steele', 'ana', 'STEELE\'S TOP 5 RIGHT NOW 🔥\n' + rows + (out.length ? '\nDropped: ' + out.map(function (id) { var q = id === 'me' ? { name: C.st.player.name } : findP(C, id); return q ? q.name : '?'; }).join(', ') + '. Don\'t @ me.' : '\nDon\'t @ me.'),
      { k: 'take', g: ['#SteeleTop5'], ab: ids.map(function (id) { return id === 'me' ? 'me' : 'p:' + id; }), mag: 1.4 });
    if (p) {
      a.list = ids; a.wk = C.week; a.s = C.season; a.on = ids[0] === 'me' ? null : ids[0];
      var miss = L.filter(function (x) { return ids.indexOf(x.isMe ? 'me' : x.id) < 0; })[0];
      if (miss) reply(C, p, 'ryan', fill('{P} not top 5 is criminal. {v} a night!!', { P: miss.isMe ? C.st.player.name : miss.name, v: f1(miss.val) }));
      if (ids.indexOf('me') >= 0) reply(C, p, 'f:mestan', 'FINALLY SOME RESPECT 🫡');
      else if (C.R.chance(0.5)) reply(C, p, 'f:mestan', fill('No {L}? Okay. Screenshot taken.', { L: sur(C.st.player.name) }));
    }
    return !!p;
  }
  function dorseyDay(C) {
    var vet = null; C.st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (p.age >= 33 && p.ovr >= 72 && (!vet || p.ovr > vet.ovr)) vet = p; }); });
    var pool = ['Young players: hydrate, sleep, watch film. In that order. Grown-man basketball starts before the game.', 'You don\'t rise to the level of your talent. You fall to the level of your habits. I learned that the hard way. Twice.',
      'Everybody wants the bag. Nobody wants the 6 AM. That\'s the whole league in one sentence.', 'Respect the vets in your locker room. They\'ve seen every version of the season you\'re about to have.'];
    if (vet) pool = pool.concat(['{P} at {age} and still doing it. Recovery, film, sleep. Young guys, take notes.', 'Shout out {P}. {age} years old and the first one in the building. That\'s a pro.']);
    post(C, 'dorsey', 'ana', line(C, 'dorsey:day', pool, vet ? { P: vet.name, age: vet.age } : {}), { k: 'take', ab: vet ? ['p:' + vet.id] : null });
    return true;
  }
  // the argument from the spec: Tripp says something, a fan snaps, Deacon corrects both, Duke asks about barbecue
  function trippDebate(C) {
    if (C.week < 4 || !C.R.chance(0.55)) return false;
    var L = leaders(C, 'pts', 10).filter(function (x) { return !x.isMe; }); if (L.length < 4) return false;
    var x = C.R.pick(L.slice(0, 8)), p = findP(C, x.id); if (!p) return false;
    var a = avg(C, p); if (!a) return false;
    var tp = post(C, 'tripp', 'ana', line(C, 'tripp:t10', ['There\'s no way {P} is a top 10 player.', '{P} is not a top 10 player and i will not be taking questions', 'unpopular opinion: {P} is the most overrated player in the league. popular opinion: i\'m right'], { P: p.name }), { k: 'take', ab: ['p:' + p.id], g: ['#Top10'], mag: 1.3 });
    if (!tp) return false;
    reply(C, tp, C.R.pick(['f:gripe', 'lp', 'gary', 'f:party', 'f:rivA']), line(C, 'snap', FAN_SNAP));
    var why = (a.stl || 0) + (a.blk || 0) < 1.2 ? fill('His defensive impact is the real issue. {s} steals and {b} blocks a night.', { s: f1(a.stl || 0), b: f1(a.blk || 0) })
      : a.fgp != null && a.fgp < 44 ? fill('His efficiency is the real issue. {f}% from the field on {fga} shots a night.', { f: a.fgp, fga: f1(a.fga || 0) })
        : fill('The real question is what the {T} are around him. {v} points a night. The player isn\'t the problem.', { T: (teamOf(C.st, p.id) || {}).name || 'team', v: f1(a.pts) });
    reply(C, tp, 'deac', line(C, 'deacfix', DEAC_FIX, { point: why }));
    reply(C, tp, 'duke', line(C, 'duke:off', DUKE_OFF, { city: myT(C).city }).replace(/^./, function (c) { return 'Anyway, ' + c.toLowerCase(); }));
    if (C.R.chance(0.4)) reply(C, tp, 'tripp', C.R.pick(['all three of you are wrong', 'i\'ll be proven right in about six years', 'duke the barbecue place is closed. like your argument']));
    return true;
  }
  var PDAY = {
    grind: ['5 AM. Gym. Again. 🦾', 'No days off. Literally, I checked.', 'Film. Lift. Shots. Sleep. Repeat.', 'they don\'t see the reps at night 🌙'],
    emoji: ['🏀🔥🔥', '😤😤', '🙏🏀💯', '👀👀👀', '🧘‍♂️'],
    cryptic: ['.', 'they know.', 'some things are better left unsaid', 'chapter ' + '{n}.', 'quiet.'],
    funny: ['my teammate just asked me if the moon is a planet. we lose tonight it\'s his fault', 'hotel wifi is the real opponent', 'flight attendant asked if I play basketball. I said "allegedly"', 'just lost a game of horse to a 9 year old. he was very good. I\'m very tired'],
    humble: ['Grateful for another day doing what I love. 🙏', 'Blessed. Locked in. Let\'s work.', 'Thank you to the fans who show up every night. It means more than you know.'],
    loud: ['GAME DAY. LOCKED IN.', 'Big one tonight. Let\'s work.', 'Feeling good today. Let\'s get it.'],
    quiet: ['Back to work.', 'Locked in.']
  };
  function playerDay(C) {
    var pick = function (t) { return C.R.shuffle(t.roster.filter(function (p) { return hasAcct(p) && pReady(C, p) && (pStyle(p) !== 'quiet' || C.R.chance(0.3)); }))[0]; };
    var teams = C.R.chance(0.5) ? [C.opp, myT(C)] : C.R.shuffle(C.st.league.teams.slice()).slice(0, 3);
    for (var i = 0; i < teams.length; i++) {
      var p = pick(teams[i]); if (!p) continue;
      var sty = pStyle(p);
      var ptx = line(C, 'p:' + p.id, PDAY[sty], { n: (p.exp || 0) + 1 }), px = post(C, 'p:' + p.id, 'ana', inVoice(C, p, ptx), { k: 'player', rx: ({ grind: 'p_work', quiet: 'p_work', funny: 'p_life', loud: 'p_gameday' })[sty] || null, img: playerPic(C, p.id, ptx), ab: ['p:' + p.id], x: teams[i].id === C.st.player.teamId ? { mate: p.id } : null });
      if (px) pMark(C, p);
      return !!px;
    }
    return false;
  }
  var FDAY = {
    opt: ['Feeling a W tonight. {Name} by 20. Book it.', 'We\'re {rec} and I\'ve never been more confident in anything.', 'Wore my lucky jersey to work. Boss said no. Wore it anyway.'],
    panic: ['if we lose tonight I\'m selling my jersey. I mean it this time', 'Can\'t watch tonight. Will be watching tonight.', 'heart rate already 140 and it\'s noon'],
    gripe: ['We\'re {rec}. Should be better. Rotation is a mess.', 'Another game, another chance to watch our coach not call timeout.', 'Somebody explain our bench minutes to me. Slowly.'],
    ruth: ['Made my lasagna for the game. Go {Name}! 💛', 'Watching with my grandson tonight. He says the {Name} need more "dawgs." I agree.', 'Say a little prayer for my boys tonight.'],
    party: ['GAME DAY PLAYLIST IS READY 🎶🎉 {Name}!!', 'Who\'s pulling up to the watch party? Wings on me (wings not on me).'],
    rivA: ['The {Rival} are {rrec}. Just thought everybody should know. 😂', 'Imagine being a {Rival} fan. Couldn\'t be me.'],
    rivB: ['Lou is quiet today. Wonder why. The {Rival} are {rrec}. 🙂', 'Still waiting for a {Rival} fan to explain their season to me.'],
    mestan: ['{Last} game day. Turn notifications on. 🔥', 'Every day I wake up and {Player} is still underrated. Tiring.'],
    hater: ['{Last} is a system player. I\'ll keep saying it.', 'People think {Last} is a star because of highlights. Watch a full game.']
  };
  function fanDay(C) {
    var F = fansOf(C.st), keys = C.R.shuffle(Object.keys(FDAY));
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], ac = acct(C.st, 'f:' + k); if (!ac) continue;
      if ((k === 'mestan' || k === 'hater') && (C.st.player.fame || 0) < 15 && C.R.chance(0.6)) continue;
      var T0 = ac.tid ? teamT(C, ac.tid) : null, rv = k === 'rivA' ? teamT(C, F.rivB) : k === 'rivB' ? teamT(C, F.rivA) : null;
      var mp = { Name: T0 ? T0.name : '', rec: T0 ? recStr(C, T0.id) : '', Rival: rv ? rv.name : '', rrec: rv ? recStr(C, rv.id) : '', Last: sur(C.st.player.name), Player: C.st.player.name };
      if ((k === 'rivA' || k === 'rivB') && rv && (rankMap(C)[rv.id] || {}).pct > 0.55) continue;
      var x = k === 'gripe' && T0 && T0.id === C.st.player.teamId ? { coach: T0.id } : null;
      if (post(C, 'f:' + k, 'ana', line(C, 'f:' + k + ':day', FDAY[k], mp), { k: 'fan', rx: k === 'mestan' ? 'me_up' : k === 'hater' ? null : k === 'gripe' ? 'gripe' : (k === 'rivA' || k === 'rivB') ? { k: 'troll', w: T0 ? T0.id : null, l: rv ? rv.id : null } : { k: 'gameday', w: T0 ? T0.id : null }, ab: k === 'mestan' || k === 'hater' ? ['me'] : T0 ? ['t:' + T0.id] : null, x: x || (k === 'hater' ? { me: -1 } : null) })) return true;
    }
    return false;
  }
  function memeDay(C) {
    var rk = rankMap(C), T = C.st.league.teams.slice().sort(function (a, b) { return ((rk[b.id] || {}).rank || 0) - ((rk[a.id] || {}).rank || 0); });
    var worst = T[0], best = T[T.length - 1], ws = streakOf(C, worst.id);
    if (C.week < 4) return false;
    var pool = ['me checking if the {W} won last night: [they did not]', 'The {W} are {wr}. At this point let the fans play. Some of them are in shape.', 'Scientists have discovered a new element. It\'s called {W} defense and it does not exist.',
      'nobody:\nthe {B} at {br}: "we\'re just taking it one game at a time"', 'the {B} group chat right now: 😎😎😎'];
    if (ws <= -4) pool.push('{W} have lost {n} straight. Someone check on them. Not me. Someone.');
    post(C, C.R.pick(['bench', 'memes']), 'meme', line(C, 'meme:day', pool, { W: worst.name, wr: recStr(C, worst.id), B: best.name, br: recStr(C, best.id), n: -ws }), { k: 'meme', ab: ['t:' + worst.id], g: ['t:' + worst.id], mag: 1.3 });
    return true;
  }
  function raeDay(C) {
    if (!C.R.chance(0.5)) return false;
    var me = myT(C), id = identity(C, C.opp.id), idM = identity(C, me.id); if (!id || !id.plays || !id.plays.length) return false;
    var pl = id.plays[0].name, b = id.builtAround && id.builtAround[0];
    post(C, 'rae', 'ana', fill('Film room 🎥 {A} vs. {B} tonight. The {B} run a lot of {pl}{bt}. Watch the weak side when they do. {sch}', { A: me.name, B: C.opp.name, pl: pl, bt: b ? ', mostly to get ' + b.name + ' going' : '', sch: idM && idM.scheme ? 'The ' + me.name + ' answer with ' + String(idM.scheme).toLowerCase() + '.' : '' }),
      { k: 'take', ab: ['t:' + C.opp.id, 't:' + me.id] });
    return true;
  }
  function maveDay(C) {
    if (C.week < 8 || !C.R.chance(0.4)) return false;
    var rk = rankMap(C), bottom = C.st.league.teams.slice().sort(function (a, b) { return ((rk[b.id] || {}).rank || 0) - ((rk[a.id] || {}).rank || 0); }).slice(0, 3);
    post(C, 'maven', 'ana', fill('Draft lottery watch 🔮 Bottom three right now: the {a} ({ar}), {b} ({br}) and {c} ({cr}). Two balls each if it holds. Everybody just above them gets three. Do the math before you tank for {y}.', { a: bottom[0].name, ar: recStr(C, bottom[0].id), b: bottom[1].name, br: recStr(C, bottom[1].id), c: bottom[2].name, cr: recStr(C, bottom[2].id), y: yearOf(C.season) + 1 }),
      { rx: 'lottery', k: 'take', g: ['#Draft'] });
    return true;
  }
  function oldDay(C) {   // the fan-photo posters from DYNAMITE are still around, still seeing things
    if (!C.R.chance(0.35)) return false;
    var who = C.R.pick(['gary', 'linda', 'dan', 'sharon']), mp = { city: myT(C).city };
    var pool = { gary: ['went back to the zoo. the gorilla remembers me', 'upper deck tonight. bringing binoculars and a hot dog the size of my arm'],
      linda: ['saw a player at the grocery store again. he was buying 14 bananas. didn\'t ask', 'kids asked why mom has 2,000 followers now. long story'],
      dan: ['dog park was quiet today. no celebrities. my dog was disappointed', 'still thinking about that chihuahua'],
      sharon: ['the pigeon is back. he looks well', 'downtown is beautiful today. no statues were harmed'] }[who];
    post(C, who, 'ana', line(C, who + ':day', pool, mp), { k: 'fan' });
    return true;
  }

  // ------------------------------------------------------------------ the summer
  function offOpen(st) {
    var F = st.fo, off = F && F.off; if (!off) return 0;
    var w = mem(st), s = off.s, bk = 'off:' + s + ':open';
    if (w.done[bk]) return 0;
    w.done[bk] = 1;
    var C = Batch(st, bk, Math.max(offTime(s, 'review'), w.now + 5), offTime(s, 'trade') + DAY);
    C.season = s; C.week = 0; C.opp = myT(C); C.offs = 1;
    var P = st.player, T = myT(C), sum = null; try { sum = C.S.seasonSummary(st); } catch (e) { sum = null; }
    var champ = st.playoff && st.playoff.bracket && st.playoff.bracket.champion ? teamT(C, st.playoff.bracket.champion) : null;
    post(C, 'deac', 'ana', fill('The offseason starts now. {c}Every other team is asking the same question this morning: what do we have to do to be them?', { c: champ ? 'The ' + champ.name + ' are champions. ' : '' }), { at: offTime(s, 'review') + 60, k: 'take', g: ['#Offseason'] });
    if (sum && sum.line && sum.line.gp) post(C, 'eli', 'ana', fill('{me}\'s season in numbers: {p} PPG, {r} RPG, {a} APG, {f}% from the field over {g} games. 📊 {v}', { me: P.name, p: sum.line.ppg, r: sum.line.rpg, a: sum.line.apg, f: sum.line.fgPct, g: sum.line.gp, v: sum.line.ppg >= 22 ? 'That\'s a star\'s line.' : sum.line.ppg >= 14 ? 'Real production.' : 'There\'s room to grow, and the summer is for growing.' }),
      { at: offTime(s, 'review') + 200, k: 'take', ab: ['me'], g: ['me'] });
    post(C, 'duke', 'ana', dukeSay(C, ['Season\'s over. Time to clean the smoker', 'Offseason means one thing to me'], { city: T.city }), { at: offTime(s, 'review') + C.R.int(600, 2000), k: 'take' });
    post(C, 'tone', 'ana', line(C, 'tone:off', ['Offseason is where you get your money AND your jumper right. Pick one. (Pick both.) 💯', 'Summer league of the mind. Unc is lockin\' in on the couch. 🛋️', 'Every year somebody comes back from the summer a different player. Who\'s it gon\' be?'], {}), { at: offTime(s, 'review') + C.R.int(2000, 4000), k: 'take' });
    // your deal
    var mine = off.offers && off.offers.me, own = mine && mine.filter(function (o) { return o.own; })[0];
    if (own) post(C, 'okafor', 'news', fill('{me} and the {T} have opened talks on a new contract, people familiar with the situation say. The first offer: {y} years at {a} a year.', { me: P.name, T: T.name, y: own.yrs, a: money(own.amt) }), { rx: 'talks', at: offTime(s, 'review') + 3 * DAY, k: 'report', ab: ['me'], g: ['me', '#FreeAgency'], mag: 1.8 });
    try { logPosts(C); } catch (e) { warn(e); }
    try { draftNight(C, s); } catch (e) { warn(e); }
    try { offTradeRumors(C); } catch (e) { warn(e); }
    try { faPreview(C, s); } catch (e) { warn(e); }
    try { newsPosts(C); } catch (e) { warn(e); }
    try { careerDiff(C); } catch (e) { warn(e); }
    try { enPosts(C); } catch (e) { warn(e); }   // v31 endorsements
    try { threads(C); } catch (e) { warn(e); }
    return commit(C).length;
  }
  // v102: the draft lottery, from the real result (frontoffice.js)
  function lotteryNight(C, s, at) {
    var L = C.st.fo.lottery; if (!L || L.s !== s || !L.rows.length) return;
    var In = L.rows.filter(function (r) { return !r.out; }), T = function (r) { return teamT(C, r.own); }, win = In[0], W = win && T(win); if (!W) return;
    var O = teamT(C, win.id), fall = In.slice().sort(function (a, b) { return (b.pick - b.seed) - (a.pick - a.seed); })[0], jump = In.slice(0, 5).sort(function (a, b) { return (b.seed - b.pick) - (a.seed - a.pick); })[0];
    var M = { y: yearOf(s) + 1, T: W.name, C: W.city, r: win.w + '-' + win.l, p: (win.p1 * 100).toFixed(1), O: O ? O.name : '' }, tag = 't:' + W.id;
    post(C, 'league', 'news', fill('The {y} #1 pick belongs to the {C} {T}. 🎱\n', M) + In.slice(0, 5).map(function (r) { return r.pick + '. ' + T(r).city + ' ' + T(r).name; }).join('\n'), { at: at, rx: 'lottery', k: 'official', ab: [tag], g: ['#DraftLottery'], mag: 2 });
    post(C, tag, 'news', fill(win.own === win.id ? 'NUMBER. ONE. PICK. 🎱🎱🎱' : 'NUMBER. ONE. PICK. 🎱 (Thank you, {O}.)', M), { at: at + 6, k: 'team', ab: [tag], g: ['#DraftLottery'], mag: 1.6 });
    post(C, 'eli', 'ana', fill('The {T} had a {p}% chance at #1. ', M) + (jump && jump.seed - jump.pick >= 4 ? 'Biggest jump into the top five: the ' + T(jump).name + ', up ' + (jump.seed - jump.pick) + ' spots. 📊' : 'Low odds are still odds. 📊'), { at: at + 14, rx: '-', k: 'take', g: ['#DraftLottery'] });
    if (fall && fall.pick - fall.seed >= 4 && T(fall)) post(C, 'bench', 'meme', fill('{T} fans watching the card for pick #{k} come out:', { T: T(fall).name, k: fall.pick }) + ' 🧍', { at: at + 20, rx: 'lottery', k: 'meme', ab: ['t:' + fall.own], g: ['#DraftLottery'], mag: 1.4 });
  }
  function draftNight(C, s) {
    var at = offTime(s, 'draft');
    try { lotteryNight(C, s, at - 2 * DAY); } catch (e) { warn(e); }
    post(C, 'league', 'news', fill('The {y} Hardwood League Draft is tonight. 🎟️', { y: yearOf(s) + 1 }), { at: at - 300, k: 'official', g: ['#Draft'], mag: 1.4 });
    post(C, 'maven', 'ana', fill('Draft night. My grades go up the second the card is turned in. Refresh accordingly. 🔮 #{y}Draft', { y: yearOf(s) + 1 }), { at: at - 120, k: 'take', g: ['#Draft'] });
  }
  function faPreview(C, s) {
    var pool = (C.st.fo.pool || []).slice().sort(function (a, b) { return b.ovr - a.ovr; }).slice(0, 5); if (pool.length < 3) return;
    var rows = pool.map(function (p, i) { var a = null; try { a = p.sx ? C.S.seasonAvg(C.st, p) : null; } catch (e) { a = null; } return (i + 1) + '. ' + p.name + ' (' + p.age + ', ' + p.pos + ')'; }).join('\n');
    post(C, 'wire', 'news', 'Free agency opens July 1. The top of the class:\n' + rows, { at: offTime(s, 'fa', 1) - 18 * 60, k: 'final', g: ['#FreeAgency'], ab: pool.map(function (p) { return 'p:' + p.id; }) });
    post(C, 'tmt', 'ana', fill('Free agency is coming and I have made 41 trade machine scenarios where {P} goes to a contender. All 41 work. (They don\'t work.)', { P: pool[0].name }), { at: offTime(s, 'fa', 1) - 12 * 60, k: 'fan', g: ['#FreeAgency'] });
  }
  function offFA(st) {
    var F = st.fo, off = F && F.off; if (!off || off.stage !== 'fa') return 0;
    var w = mem(st), s = off.s, d = off.day || 1, bk = 'off:' + s + ':fa:' + d;
    if (w.done[bk]) return 0;
    w.done[bk] = 1;
    var t0 = offTime(s, 'fa', d), C = Batch(st, bk, Math.max(t0, w.now + 5), Math.max(t0, w.now + 5) + 13 * 60);
    C.season = s; C.week = 0; C.opp = myT(C); C.offs = 1;
    var n0 = (F.log || []).filter(function (e) { return !e.tw && e.k === 'sign'; }).length;
    if (d === 1) post(C, 'league', 'news', 'Free agency is officially open. 📝 Follow along here for every signing.', { at: C.t0, k: 'official', g: ['#FreeAgency'], mag: 1.5 });
    try { logPosts(C); } catch (e) { warn(e); }
    try { faRumors(C); } catch (e) { warn(e); }
    if (d > 1) post(C, 'wire', 'news', fill('Free agency, day {d}: {n} new signing{s} today. {left} of the top 20 free agents are still unsigned.', { d: d, n: n0, s: n0 === 1 ? '' : 's', left: (F.pool || []).filter(function (p) { return p.ovr >= 70; }).length }), { at: C.t1 - 60, k: 'final', g: ['#FreeAgency'] });
    if (C.R.chance(0.5)) post(C, 'duke', 'ana', dukeSay(C, ['Free agency got everybody up early. Not me', 'I signed for a ham sandwich and a handshake in my day'], { city: myT(C).city }), { k: 'take', g: ['#FreeAgency'] });
    if (C.R.chance(0.5)) post(C, 'tripp', 'ana', C.R.pick(['the team that wins free agency never wins the title. the team that loses free agency also never wins. think about it', 'free agency is just a trade deadline wearing sunglasses', 'i would not sign any of these guys. i would sign me. i am available']), { k: 'take', g: ['#FreeAgency'] });
    try { newsPosts(C); } catch (e) { warn(e); }
    try { careerDiff(C); } catch (e) { warn(e); }
    try { enPosts(C); } catch (e) { warn(e); }   // v31 endorsements
    try { threads(C); } catch (e) { warn(e); }
    return commit(C).length;
  }
  function offDone(st) {
    var F = st.fo, off = F && F.off; if (!off || off.stage !== 'done') return 0;
    var w = mem(st), s = off.s, bk = 'off:' + s + ':done';
    if (w.done[bk]) return 0;
    w.done[bk] = 1;
    var C = Batch(st, bk, Math.max(offTime(s, 'summer'), w.now + 5), offTime(s, 'camp') - DAY);
    C.season = s; C.week = 0; C.opp = myT(C); C.offs = 1;
    try { logPosts(C); } catch (e) { warn(e); }
    // summer workouts: players with accounts, in their own voice
    var ps = []; st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (hasAcct(p) && p.age <= 27) ps.push(p); }); });
    C.R.shuffle(ps).slice(0, 3).forEach(function (p) {
      post(C, 'p:' + p.id, 'ana', line(C, 'p:' + p.id + ':sum', ['Summer work 🦾 Different this year.', 'Nobody watching. Good.', 'Added something to the bag. You\'ll see. 👀', 'Two-a-days in the heat. Let\'s go.', 'Offseason mode: on. 📵'], {}), { rx: 'p_work', k: 'player', ab: ['p:' + p.id] });
    });
    // way too early rankings, by real team strength
    var top = st.league.teams.slice().sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); }).slice(0, 5);
    post(C, 'steele', 'ana', 'WAY TOO EARLY TOP 5 🔥\n' + top.map(function (t, i) { return (i + 1) + '. ' + t.city + ' ' + t.name; }).join('\n') + '\nScreenshot it. I\'ll deny it in April.', { k: 'take', g: ['#SteeleTop5'], ab: top.map(function (t) { return 't:' + t.id; }), mag: 1.3 });
    post(C, 'duke', 'ana', line(C, 'duke:off', DUKE_OFF, { city: myT(C).city }), { k: 'take' });
    post(C, 'tone', 'ana', line(C, 'tone:sum', ['Saw some summer workout videos. Y\'all doin\' too much with the cones. Just hoop. 😂', 'Unc at the beach. Unc still checkin\' the free agency tracker. Both can be true.'], {}), { k: 'take' });
    try { newsPosts(C); } catch (e) { warn(e); }
    try { careerDiff(C); } catch (e) { warn(e); }
    try { enPosts(C); } catch (e) { warn(e); }   // v31 endorsements
    try { threads(C); } catch (e) { warn(e); }
    return commit(C).length;
  }

  // ------------------------------------------------------------------ a new season
  function preSeason(st) {
    var w = mem(st), s = st.season, bk = 'ss:' + s, S = SimM();
    if (w.done[bk] || st.phase !== 'regular') return 0;
    var g = S.nextGame(st); if (!g || g.week !== 1) return 0;
    w.done[bk] = 1;
    var t0 = s > 1 ? offTime(s - 1, 'camp') : seasonStart(s) - 4 * DAY;
    var C = Batch(st, bk, Math.max(t0, w.now + 5), gameTime(s, 1, st) - 8 * 60);
    C.season = s; C.week = 0; C.opp = g.opp;
    var P = st.player, T = myT(C), top = st.league.teams.slice().sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); }), mid = top.slice(8, 18);
    var Y = yearOf(s), yy = String(Y).slice(2) + '-' + String(Y + 1).slice(2);
    try { rumorsAtSeasonStart(C); } catch (e) { warn(e); }
    post(C, 'league', 'news', fill('The {yy} Hardwood League season tips off October 21. 🏀', { yy: yy }), { at: C.t0 + 60, k: 'official', g: ['#OpeningNight'], mag: 1.6 });
    post(C, 't:' + T.id, 'news', fill('Media day 📸 The {yy} {N} are here. {tag}', { yy: yy, N: T.name, tag: teamTag(T) }), { rx: 'mediaday', k: 'team', ab: ['t:' + T.id, 'me'] });
    var same = w.arc.dpick === top[0].id; w.arc.dpick = top[0].id;
    post(C, 'deac', 'ana', fill(same ? 'Same pick as last year, and I won\'t apologize for it: the {A} win the {yy} title. Somebody take it from them. I\'ll wait.' : 'My pick to win it all in {yy}: the {A}. The best roster in the league, and it\'s not especially close. Everyone else is playing for second until someone proves otherwise.', { A: top[0].city + ' ' + top[0].name, yy: yy }), { k: 'take', ab: ['t:' + top[0].id], g: ['#Predictions'], mag: 1.3 });
    var tp = C.R.pick(mid);
    post(C, 'tripp', 'ana', fill('my champion this year: the {T}. nobody else has the guts to say it. nobody else has the lack of information to say it', { T: tp.city + ' ' + tp.name }), { k: 'take', ab: ['t:' + tp.id], g: ['#Predictions'], mag: 1.2 });
    post(C, 'eli', 'ana', fill('Preseason projections 📊 Top tier: {a}, {b}, {c}. The {d} are the team the model likes more than you do.', { a: top[0].name, b: top[1].name, c: top[2].name, d: top[C.R.int(4, 8)].name }), { rx: 'proj', k: 'take', g: ['#Predictions'] });
    post(C, 'duke', 'ana', dukeSay(C, ['New season. Same ol\' Duke. I like the {T} this year', 'Season about to start and I can feel it in my knees'], { T: C.R.pick(top.slice(0, 6)).name, city: T.city }), { k: 'take' });
    // expectations for you, from where you are
    var ov = S.ovr(P), yrs = (P.career && P.career.seasons ? P.career.seasons.length : 0);
    var M = { me: P.name, P: sur(P.name), T: T.name };
    if (yrs === 0) post(C, 'tone', 'ana', line(C, 'tone:rook', ['Keep an eye on the rookie {me}. Young fella got a little somethin\'. Little. We\'ll see. 👀', 'Rookie {me} about to learn what grown-man basketball is. Welcome, young fella. 🫡'], M), { k: 'take', ab: ['me'], g: ['me'] });
    else if (ov >= 85) post(C, 'deac', 'ana', line(C, 'deac:exp', ['Expectations for {me} this season are simple. Anything short of the Finals is a disappointment. That\'s what happens when you get this good.', 'Year {n} for {me}. He\'s not a prospect anymore. He\'s the reason the {T} are in the conversation.'], Object.assign(M, { n: yrs + 1 })), { k: 'take', ab: ['me'], g: ['me'], mag: 1.4 });
    else post(C, C.R.pick(['dorsey', 'tone']), 'ana', line(C, 'exp:me', ['Year {n} for {me}. This is the year you find out who he is. Breakout or plateau. No in-between.', 'I want to see {P} take a step this year. The tools are there. Now the habits.'], Object.assign(M, { n: yrs + 1 })), { k: 'take', ab: ['me'], g: ['me'] });
    post(C, 'f:opt', 'ana', fill('This is our year. I say it every year. This year I mean it. {tag}', { tag: teamTag(teamT(C, fansOf(st).opt)) }), { k: 'fan' });
    post(C, 'f:panic', 'ana', 'Season hasn\'t started and I already need a nap', { k: 'fan' });
    try { logPosts(C); } catch (e) { warn(e); }
    try { newsPosts(C); } catch (e) { warn(e); }
    try { careerDiff(C); } catch (e) { warn(e); }
    try { enPosts(C); } catch (e) { warn(e); }   // v31 endorsements
    try { threads(C); } catch (e) { warn(e); }
    return commit(C).length;
  }
  // a brand-new career: your draft night, the night Tweeter met you
  function draftMe(st) {
    var w = mem(st), bk = 'init:draft';
    if (w.done[bk]) return 0;
    w.done[bk] = 1;
    var P = st.player, d = P.draft || {}, T = SimM().myTeam(st), at = offTime(0, 'draft');
    var C = Batch(st, bk, at, at + 600); C.season = 0; C.week = 0; C.opp = T;
    var M = { me: P.name, P: sur(P.name), T: T.city + ' ' + T.name, N: T.name, k: d.pick, ord: d.pick ? ord(d.pick) : '', y: d.year || yearOf(0) + 1, sch: d.school ? ' out of ' + d.school : '', pos: posWord(P.position) };
    var ct = P.contract || {};
    if (d.pick) {
      post(C, 'league', 'news', fill('With the {ord} pick in the {y} Hardwood League Draft, the {T} select {me}{sch}.', M), { at: at + d.pick * 6, k: 'official', ab: ['me', 't:' + T.id], g: ['me', '#Draft'], dr: { pid: 'me', n: P.name, tid: T.id, pick: d.pick, y: M.y, pos: P.position }, mag: 2 });
      var gr = d.pick <= 3 ? 'A' : d.pick <= 10 ? C.R.pick(['A-', 'B+']) : C.R.pick(['B', 'B+', 'C+']);
      post(C, 'maven', 'ana', fill('{ord}: {N} take {me}. Grade: {g}. {why}', Object.assign(M, { g: gr, why: d.pick <= 5 ? 'Day-one {pos}. The tools jump off the tape.' : 'Value pick. The upside is real if the jumper comes along.' })).replace('{pos}', M.pos), { rx: 'draftgrade', at: at + d.pick * 6 + 3, k: 'take', ab: ['me'], g: ['#Draft'] });
    } else {
      post(C, 'wire', 'news', fill('{me} went undrafted and has signed with the {T}.', M), { at: at + 400, k: 'final', ab: ['me', 't:' + T.id], g: ['me'] });
      post(C, 'tone', 'ana', fill('Undrafted. Same as me. Remember everybody who passed, {P}. I did. 💯', M), { at: at + 420, k: 'take', ab: ['me'], g: ['me'] });
    }
    post(C, 't:' + T.id, 'news', fill('Welcome to {city}, {me}. 🤝 {tag}', Object.assign(M, { city: T.city, tag: teamTag(T) })), { rx: 't_welcome', at: at + (d.pick || 60) * 6 + 8, k: 'team', ab: ['me', 't:' + T.id], g: ['me'], mag: 1.5 });
    if (ct.amt) post(C, 'kaplan', 'news', fill('{me} has agreed to his rookie deal with the {N}: {y} years, {a} a year.', Object.assign(M, { y: (ct.end || 1) - (ct.start || 1) + 1, a: money(ct.amt) })), { at: at + 2 * DAY, k: 'report', rx: 'report', ab: ['me'], g: ['me'], ct: { pid: 'me', n: P.name, tid: T.id, amt: ct.amt, yrs: (ct.end || 1) - (ct.start || 1) + 1, k: 'rookie' } });
    post(C, 'deac', 'ana', fill('I watched the tape on {me}. The talent is obvious. What I want to see is what he does when the shot isn\'t falling. That\'s where careers are made.', M), { at: at + 300, k: 'take', ab: ['me'], g: ['me'] });
    post(C, 'tripp', 'ana', fill('{P} will be either a superstar or out of the league in three years. i\'m saying both so i\'m right', M), { at: at + 330, k: 'take', ab: ['me'], g: ['me'] });
    post(C, 'duke', 'ana', dukeSay(C, ['Congratulations to young {P} and his family', 'Draft night always gets me emotional'], { P: sur(P.name), city: T.city }), { at: at + 360, k: 'take' });
    post(C, 'f:mestan', 'ana', fill('Day one. {me} fan account starts NOW. Remember this post. 🫡', M), { rx: 'me_up', at: at + 500, k: 'fan', ab: ['me'] });
    post(C, 'f:opt', 'ana', fill('{P}!!!! I LOVE THIS PICK. WE\'RE WINNING A TITLE.', M), { rx: 'draftpick', at: at + 470, k: 'fan', ab: ['me'] });
    post(C, 'f:hater', 'ana', fill('{P}? Okay. Bookmark this: bust.', M), { at: at + 560, k: 'fan', ab: ['me'], x: { me: -1 } });
    try { threads(C); } catch (e) { warn(e); }
    return commit(C).length;
  }
  // an older save opening Tweeter for the first time: everything already in the log is history, not news
  function catchUp(st) {
    var w = mem(st), F = st.fo;
    if (w.done.init) return;
    w.done.init = 1;
    var played = (st.player.career && st.player.career.seasons && st.player.career.seasons.length) || (st.schedule || []).some(function (g) { return g.played; });
    var C0 = { st: st, w: w, S: SimM(), F: FOM(), R: mkRng(w.salt) };
    fansOf(st);
    if (!played && st.season <= 1) { draftMe(st); return; }
    (F && F.log || []).forEach(function (e) { e.tw = 1; });
    (st.news || []).forEach(function (n) { if (n && n.t) w.newsT = Math.max(w.newsT || 0, n.t); });
    snapNow(C0);
    if (st.phase === 'offseason' && F && F.off) w.now = Math.max(w.now, offTime(F.off.s, 'review'));
    else { var g = C0.S.nextGame(st); w.now = Math.max(w.now, g ? gameTime(st.season, g.week, st) - 3 * DAY : seasonStart(st.season)); if (g && g.week > 1) w.done['ss:' + st.season] = 1; }
  }

  // The shoe brands' commercials. Only a short key lives in the post, never the video bytes; tweeterui.js knows the files.
  // Each one airs once per save, and only while the players filmed in it are still in the league.
  function castOf(st, names) {
    var ids = [];
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (names.indexOf(p.name) >= 0) ids.push('p:' + p.id); }); });
    return ids;
  }
  function film(st, key, acct, text, cast) {
    var w = mem(st), C = Batch(st, key + 'Film', w.now);
    var p = post(C, acct, 'news', text, { rx: 'film', dt: 0, k: 'film', ab: cast, mag: 3 });
    if (p) p.video = key;
    var n = commit(C).length;
    w.done[key + 'Film'] = 1;
    return n;
  }
  function openingFilm(st) {
    var w = mem(st), sched = st.schedule || [], n = 0;
    // Swish opens the very first season, before a game is played.
    var opening = st.season === 1 && st.phase === 'regular' && !sched.some(function (g) { return g.played; });
    if (!w.done.swishFilm && opening) {
      n += film(st, 'swish', 'swish', 'Kingston Blaze & Atlas Brandvold on their day off. 🍇\n\nWE DO IT DIFFERENT.', castOf(st, ['Kingston Blaze', 'Atlas Brandvold']));
    }
    // The Vest answers once the season is under way. A save that is already past opening night gets it the next time Tweeter fills.
    if (!w.done.vestFilm && !opening) {
      var dash = castOf(st, ['Dashiell Quintero']);
      if (dash.length) n += film(st, 'vest', 'vest', 'We sat Dashiell Quintero down to talk about the shoe. The camera never looked up. 👟\n\nEYES UP HERE.', dash);
    }
    // Boxi's follows a few game days later, so the brands don't all post at once. Orion has the lines, so it needs him.
    var settled = st.season > 1 || st.phase !== 'regular' || sched.filter(function (g) { return g.played; }).length >= 4;
    if (!w.done.boxisFilm && settled) {
      if (castOf(st, ['Orion Castellanos']).length) n += film(st, 'boxis', 'boxis', 'Some kids at the skatepark got hold of our basketball shoes. Orion Castellanos had a question. 🛹\n\nDO YOUR THING.', castOf(st, ['Orion Castellanos', 'Bogdan Tangitau', 'Hakim Ozuna']));
    }
    return n;
  }

  // Commissioner has no player. Use league posts and the most recent results, never the rookie draft or player events.
  function commissionerFeed(st) {
    var w = mem(st), cm = st.commish, key = st.season + ':' + (cm.n || 0);
    if (w.cmKey === key) return 0;
    var last = cm.last, played = st.schedule.filter(function (g) { return g.played; }).length;
    var at = played ? gameTime(st.season, played, st) + 150 : seasonStart(st.season);
    var C = Batch(st, 'cm:' + key, Math.max(w.now, at));
    C.season = st.season;
    if (!last) {
      post(C, 'league', 'news', 'Opening night is here. Who takes home the ' + (yearOf(st.season) + 1) + ' title? #OpeningNight', { dt: 0, g: ['#OpeningNight'] });
    } else if (last.allStar) {
      var a = last.allStar;
      post(C, 'league', 'news', 'All-Star Weekend ⭐' + (a.mvp ? ' Game MVP: ' + a.mvp + '.' : '') + (a.contest ? ' Three-point champion: ' + a.contest + '.' : ''), { dt: 0 });
    } else if (last.games && last.games.length) {
      var g = last.games.reduce(function (a, b) { return Math.abs(a.sa - a.sb) <= Math.abs(b.sa - b.sb) ? a : b; });
      var winner = C.S.team(st, g.sa > g.sb ? g.a : g.b), loser = C.S.team(st, g.sa > g.sb ? g.b : g.a);
      if (winner && loser) post(C, 'league', 'news', last.label + ' · ' + winner.name + ' beat the ' + loser.name + ', ' + Math.max(g.sa, g.sb) + '–' + Math.min(g.sa, g.sb) + '.', {
        dt: 0, ab: ['t:' + winner.id, 't:' + loser.id], sc: { a: g.a, b: g.b, sa: g.sa, sb: g.sb, po: last.phase === 'playoffs' }
      });
    }
    w.arc.gn = cm.n || 0;
    leagueChatter(C);
    var n = commit(C).length + openingFilm(st);
    w.cmKey = key;
    return n;
  }

  // ------------------------------------------------------------------ the entry points
  function afterGame(st, night) {
    try {
      catchUp(st);
      var n = onNight(st, night), w = mem(st);
      if (night && night.my) w.my.last = { key: night.key, win: night.my.sa > night.my.sb, pts: night.my.line && !night.my.sat ? night.my.line.pts : null, opp: night.my.b, po: !!night.po };
      if (night && night.my) hypeResult(st, night);
      return n;
    } catch (e) { warn(e); return 0; }
  }
  // called whenever the hub or the front office opens: writes whatever has happened since, once
  function sync(st) {
    if (!st || !st.player || !st.league) return 0;
    var n = 0;
    try {
      var w = mem(st);
      rxRefresh(st);   // v84.1: old posts get the new crowd, once
      if (st.commish) return commissionerFeed(st);
      catchUp(st);
      pruneDone(st);
      if (w.arc.myTid == null) w.arc.myTid = st.player.teamId;
      var c0 = st.player.contract, ck = c0 ? [c0.start, c0.end, c0.amt || c0.salary, c0.team].join(':') : '';
      if (w.arc.ck == null) w.arc.ck = ck; else if (w.arc.ck !== ck) { w.arc.ck = ck; w.arc.ctNew = { s: st.season, ck: ck }; }
      if (w.arc.myTid !== st.player.teamId) { w.arc.moved = { from: w.arc.myTid, to: st.player.teamId, s: st.season, n: w.n }; w.arc.myTid = st.player.teamId; }
      if (st.phase === 'offseason') { n += offOpen(st); n += offFA(st); n += offDone(st); }
      else { n += preSeason(st); n += preGame(st); }
      n += loose(st);
      n += openingFilm(st);
    } catch (e) { warn(e); }
    return n;
  }
  // anything that happened outside a batch (a trade you asked for, a nickname earned in the shop...)
  function loose(st) {
    var w = mem(st), F = st.fo, fresh = F && F.log && F.log.some(function (e) { return !e.tw; }), nw = (st.news || []).some(function (x) { return x && x.t > (w.newsT || 0); });
    var P = st.player, s = w.snap, ch = s.init && (s.nick !== (P.nickname || null) || (!!P.legendOf !== !!s.legend));
    var en = st.end && st.end.log && st.end.log.some(function (e) { return !e.tw && !(st.end.pending && st.end.pending.id === e.id); });   // v31
    if (!fresh && !nw && !ch && !en) return 0;
    var C = Batch(st, 'loose:' + w.n, w.now + 5, w.now + 120); C.season = st.season; C.week = 0; C.opp = myT(C);
    try { logPosts(C); } catch (e) { warn(e); }
    try { newsPosts(C); } catch (e) { warn(e); }
    try { careerDiff(C); } catch (e) { warn(e); }
    try { enPosts(C); } catch (e) { warn(e); }   // v31 endorsements
    try { threads(C); } catch (e) { warn(e); }
    return commit(C).length;
  }
  // v46 (Shine, the off days): posts written by another module (HR.Days, HR.Love): an afternoon at the bowling alley, a
  // courtside sighting, a gossip page, her post about you. posts: [{ a, c, t, k, ab, img, mag, rep: [{ a, t }] }]. Each key is
  // written once. img may name a player (pid) to be drawn the way the feed draws everybody else.
  function extPosts(st, key, posts) {
    var w = mem(st); if (!key || w.done[key] || !posts || !posts.length) return 0;
    w.done[key] = 1;
    var C = Batch(st, key, w.now + 5, w.now + 150); C.season = st.season; C.week = 0; C.opp = myT(C);
    posts.forEach(function (x) {
      if (!x || !x.a || !x.t || !acct(st, x.a)) return;
      var img = x.img || null;
      if (img && img.pid) { var o = {}; for (var k in img) if (k !== 'm' && k !== 'pid') o[k] = img[k]; img = pic(C, img.m, img.pid, o); }
      else if (img) img.sd = C.R.int(1, 997);
      var p = post(C, x.a, x.c || 'news', x.t, { k: x.k || null, ab: x.ab || null, img: img, mag: x.mag || 1, rx: x.rx != null ? x.rx : null });
      if (p && x.rep) x.rep.forEach(function (r) { if (r && r.a && r.t && acct(st, r.a)) reply(C, p, r.a, r.t); });
    });
    return commit(C).length;
  }
  function pruneDone(st) {
    var w = mem(st), s = st.season;
    if (w.doneS === s) return;
    w.doneS = s;
    Object.keys(w.done).forEach(function (k) { var m = /^[^:]+:(\d+)/.exec(k); if (m && +m[1] < s - 1) delete w.done[k]; });
    Object.keys(w.my.pr).forEach(function (k) { var m = /^(\d+):/.exec(k); if (m && +m[1] < s - 1) delete w.my.pr[k]; });
    Object.keys(w.my.lk).forEach(function (id) { if (+id < w.n - 900) delete w.my.lk[id]; });
    Object.keys(w.my.rp).forEach(function (id) { if (+id < w.n - 900) delete w.my.rp[id]; });
  }

  // ------------------------------------------------------------------ you on Tweeter: likes, replies and posts that matter
  // Everything you do here is public. Liking a fan's "fire the GM" post is noticed by the GM; replying "👀" to your own trade
  // rumor gets reported. Nothing is hidden behind a number on screen: the app tells you what people saw.
  function byId(w, id) { id = +id; for (var i = 0; i < w.posts.length; i++) if (w.posts[i].id === id) return w.posts[i]; return null; }
  function winKey(st) {
    var off = st.fo && st.fo.off;
    if (st.phase === 'offseason') return st.season + ':off:' + (off ? off.stage + (off.day || 0) : '');
    var g = SimM().nextGame(st); return st.season + ':' + st.phase + ':' + (g ? g.week : 0);
  }
  function like(st, id) {
    var w = mem(st), p = byId(w, id); if (!p) return null;
    if (w.my.lk[p.id]) { delete w.my.lk[p.id]; p.l = Math.max(0, p.l - 1); return { on: false, l: p.l }; }
    w.my.lk[p.id] = 1; p.l++;
    if (st.commish) return { on: true, l: p.l };
    var T = SimM().myTeam(st), x = p.x || {}, res = { on: true, l: p.l, fx: '' }, o = null, note = null;
    if (x.gm && x.gm === T.id) { o = { gm: -2, why: 'Liked a post roasting the front office' }; note = 'gm'; }
    else if (x.coach && x.coach === T.id) { o = { coach: -2, why: 'Liked a post blaming the coach' }; note = 'coach'; }
    else if (x.rumor && p.c === 'rum') { o = { gm: -2.5, fans: 0.01, why: 'Liked a trade rumor about yourself' }; note = 'rumor'; }
    else if (x.mate) { var k = 'mate:' + st.season + ':' + x.mate; if (!w.my.pr[k]) { w.my.pr[k] = 1; o = { coach: 0.6, why: 'Showed love to a teammate online' }; } }
    else if (p.ab && p.ab.indexOf('me') >= 0 && p.a.indexOf('f:') === 0 && x.me !== -1) { if (C_once(w, 'fanlike:' + winKey(st))) o = { fans: 0.004 }; }
    else if (x.me === -1 && p.a === 'f:hater') { if (C_once(w, 'haterlike:' + st.season)) { o = { fans: 0.01 }; note = 'hater'; } }
    if (o) res.fx = fx(st, o);
    if (note && C_once(w, 'likenote:' + note + ':' + winKey(st))) likeNote(st, p, note);
    w.my.ax.unshift({ k: 'like', id: p.id, fx: res.fx, at: w.now }); w.my.ax.length = Math.min(w.my.ax.length, 12);
    return res;
  }
  function C_once(w, k) { if (w.my.pr[k]) return false; w.my.pr[k] = 1; return true; }
  function likeNote(st, p, kind) {   // people notice what you like
    var w = mem(st), C = Batch(st, 'lk:' + p.id, w.now + 8, w.now + 90), P = st.player, T = myT(C), src = acct(st, p.a) || {};
    C.season = st.season; C.week = 0; C.opp = T;
    var M = { me: P.name, h: src.handle || '', T: T.name, GM: T.gm ? T.gm.name : 'the GM', co: T.coach ? sur(T.coach.name) : 'the coach' };
    if (kind === 'gm') post(C, 'leaks', 'rum', fill('👀 {me} just liked a post calling for {GM} to be fired. Things are fine in {c}. Probably.', Object.assign(M, { c: T.city })), { q: p.id, k: 'rumor', ab: ['me', 't:' + T.id], g: ['me'], mag: 1.6 });
    else if (kind === 'coach') post(C, 'b:' + T.id, 'news', fill('{me} liked a fan\'s post blaming Coach {co} for last night. Worth noting, given the minutes lately. I\'ve asked both sides about it.', M), { q: p.id, k: 'report', ab: ['me', 't:' + T.id], g: ['me'], mag: 1.4 });
    else if (kind === 'rumor') post(C, C.R.pick(['leaks', 'intel']), 'rum', fill('{me} LIKED the rumor about himself 👀👀👀 You can\'t make this up.', M), { q: p.id, k: 'rumor', ab: ['me'], g: ['me'], mag: 1.8 });
    else if (kind === 'hater') post(C, 'f:hater', 'ana', fill('{me} liked my post. Respect, honestly. Still not a star.', M), { q: p.id, k: 'fan', ab: ['me'] });
    commit(C);
  }
  // what you could say back, depending on the post
  var TONES = {
    classy: { lab: 'Classy', txt: ['Appreciate the conversation. Back to work. 🙏', 'Fair. I\'ll keep getting better.', 'All love. See you next game.'] },
    confident: { lab: 'Confident', txt: ['Watch the next one. 🤫', 'Noted. 📝', 'I\'ll let the next game answer that.'] },
    clapback: { lab: 'Clap back', txt: ['You\'ve never guarded anybody in your life.', 'Must be nice to watch on mute.', 'Bookmark this. Come back in April.'] },
    thanks: { lab: 'Thank them', txt: ['Appreciate you! 🙏', 'Day ones 🫡', 'Means a lot. Let\'s keep going.'] },
    deny: { lab: 'Shut it down', txt: ['Not true. I\'m locked in right here.', 'Fake news. Nobody talks for me but me.', 'Y\'all make this stuff up. I\'m where I want to be.'] },
    nocomment: { lab: 'No comment', txt: ['No comment. Focused on the next game.', 'I just hoop.'] },
    eyes: { lab: 'Post 👀', txt: ['👀'] },
    hype: { lab: 'Hype it up', txt: ['LET\'S GOOO 🔥', 'Dub. On to the next. 💪', 'That\'s my brother right there 🔥'] },
    agree: { lab: 'Agree', txt: ['Facts. 💯', 'He\'s not wrong.', 'Said what needed to be said.'] },
    disagree: { lab: 'Disagree', txt: ['Nah. Not even close.', 'Respectfully, no.', 'Watch the games, then we can talk. 😂'] },
    laugh: { lab: 'Laugh', txt: ['😂😂😂', '💀', 'I can\'t with this app 😭'] },
    trash: { lab: 'Talk trash', txt: ['See you next time. Bring a friend.', 'Funny, I remember it differently. 🤫', 'Lot of talk for a guy I just cooked.'] }
  };
  function replyOpts(st, id) {
    var w = mem(st), p = byId(w, id); if (!p) return { opts: [] };
    if (w.my.rp[p.id]) return { opts: [], why: 'You already replied to this one.' };
    var a = acct(st, p.a) || {}, T = SimM().myTeam(st), aboutMe = p.ab && p.ab.indexOf('me') >= 0, o = [];
    if (p.c === 'rum' && aboutMe) o = ['deny', 'nocomment', 'eyes'];
    else if (aboutMe && a.host) o = ['classy', 'confident', 'clapback'];
    else if (aboutMe && a.fan === 'hater') o = ['classy', 'confident', 'clapback'];
    else if (aboutMe && a.tier === 'fan') o = ['thanks', 'confident'];
    else if (a.tid === T.id && (a.tier === 'team' || a.tier === 'player')) o = ['hype'];
    else if (a.pid && w.riv[a.pid] && w.riv[a.pid].on) o = ['trash', 'classy'];
    else if (aboutMe) o = ['classy', 'confident'];
    else if (p.c === 'meme') o = ['laugh'];
    else if (a.host || a.tier === 'analyst' || a.tier === 'fan') o = ['agree', 'disagree', 'laugh'];
    else if (a.tier === 'player') o = ['hype', 'laugh'];
    else o = ['agree', 'laugh'];
    return { opts: o.map(function (k) { return { k: k, lab: TONES[k].lab, txt: TONES[k].txt[hash(p.id + k) % TONES[k].txt.length] }; }) };
  }
  function userReply(st, id, tone) {
    var w = mem(st), p = byId(w, id); if (!p || !TONES[tone] || w.my.rp[p.id]) return null;
    var q = winQ(st); q.r++;
    var P = st.player, a = acct(st, p.a) || {}, T = SimM().myTeam(st), txt = TONES[tone].txt[hash(p.id + tone) % TONES[tone].txt.length];
    if (a.handle && tone !== 'eyes') txt = '@' + a.handle + ' ' + txt;
    p.rep = p.rep || [];
    var last = p.rep.length ? p.rep[p.rep.length - 1].at : p.at, at = Math.max(w.now, last) + 1;
    p.rep.push({ a: 'me', t: txt, at: at, l: Math.round((P.fans || 2000) * 0.004) + 3, mine: 1 });
    p.rp++;
    w.my.rp[p.id] = tone;
    var o = {}, resp = null, R = mkRng(hash(w.salt + ':rp:' + p.id));
    if (tone === 'classy') { o = { fans: 0.004, fame: 0.2 }; if (a.host) { o.host = a.host; o.hd = 0.15; } }
    else if (tone === 'confident') { o = { fans: 0.008, fame: 0.3 }; if (a.host) { o.host = a.host; o.hd = a.host === 'tone' ? 0.15 : a.host === 'deac' ? -0.05 : 0.05; } }
    else if (tone === 'clapback') { o = { fans: 0.02, fame: 0.5 }; if (a.host) { o.host = a.host; o.hd = -0.35; o.coach = -0.8; o.why = 'Got into it with an analyst online'; } }
    else if (tone === 'thanks') o = { fans: 0.003 };
    else if (tone === 'deny') o = { gm: 1.5, why: 'Shut down a trade rumor in public' };
    else if (tone === 'nocomment') o = { gm: 0.5, why: 'Stayed quiet about a rumor' };
    else if (tone === 'eyes') o = { gm: -3, fans: 0.015, fame: 0.4, why: 'Posted 👀 under your own trade rumor' };
    else if (tone === 'hype') o = { coach: a.tier === 'player' ? 0.5 : 0.3, fans: 0.002, why: 'Hyped up the team online' };
    else if (tone === 'agree') { o = { fans: 0.002 }; if (a.host) { o.host = a.host; o.hd = 0.08; } }
    else if (tone === 'disagree') { o = { fans: 0.005, fame: 0.1 }; if (a.host) { o.host = a.host; o.hd = -0.08; } }
    else if (tone === 'laugh') o = { fans: 0.002 };
    else if (tone === 'trash') o = { fans: 0.015, fame: 0.4, coach: -0.3, heat: a.pid, why: 'Talked trash to a rival online' };
    var eff = fx(st, o);
    // they answer
    var RESP = {
      deac: { agree: 'Glad somebody was listening.', disagree: 'Then make the case. I\'ll wait.', laugh: 'I wasn\'t joking.', classy: 'Respect. That\'s how you handle it.', confident: 'Then show me. I\'ll be watching. I always am.', clapback: 'I\'ve been called worse by better. Show me on the floor, young man.' },
      tone: { agree: 'See? Young fella KNOWS. 💯', disagree: 'Oh you wanna debate Unc? Pull up to the studio 😂', laugh: '😂😂 he get it', classy: 'Young fella got manners. 🫡', confident: 'I LIKE THAT. Unc approves. 😂🔥', clapback: 'OHHH he said it with his chest 😂 I\'m bein\' real, I respect it.' },
      tripp: { agree: 'finally someone with taste', disagree: 'you will be apologizing in april', laugh: 'it wasn\'t a joke but i\'ll take the engagement', classy: 'this is exactly what someone who is overrated would say', confident: 'noted. i will be wrong about you in a different way next week', clapback: 'blocked. unblocked. i need the engagement' },
      duke: { agree: 'Preach! Now somebody answer my barbecue question.', disagree: 'Well I\'ll be. Agree to disagree. Over a plate.', laugh: 'Ha! Glad somebody laughin\' at somethin\' I said.', classy: 'Good young man right there. Raised right. Anyway, anybody know a good catfish place?', confident: 'Ha! I like him. Reminds me of me. Before the knees.', clapback: 'Whoa now. Everybody calm down and get a plate.' }
    };
    if (a.host) resp = RESP[a.host][tone] || null;
    else if (a.fan === 'hater') resp = tone === 'clapback' ? 'He replied to me 😂 Living rent free. Still a system player.' : tone === 'classy' ? 'Okay that was classy. Still not a star though.' : 'We\'ll see.';
    else if (p.c === 'rum') resp = tone === 'deny' ? (a.tier === 'rumor' ? 'Sources say otherwise. 👀' : 'Noted. Story stands as reported.') : tone === 'eyes' ? (a.tier === 'rumor' ? 'HE KNOWS 🚨🚨' : null) : null;
    else if (a.tier === 'fan' && (tone === 'agree' || tone === 'laugh')) resp = R.pick(['HE REPLIED 😭', 'wait he agrees with me??', 'I\'m never logging off']);
    else if (a.tier === 'fan' && tone === 'disagree') resp = R.pick(['ok fair', 'respectfully I stand by it', 'he came to MY replies 😭']);
    else if (a.tier === 'fan' && tone === 'thanks') resp = R.pick(['HE REPLIED 😭😭😭', 'framing this', 'I\'m never logging off']);
    else if (tone === 'trash' && a.pid) resp = R.pick(['we\'ll see. 🤫', 'circle the date.', 'lol ok.']);
    else if (tone === 'hype' && a.tier === 'player') resp = R.pick(['🔥🔥', 'that\'s my guy', '🤝']);
    if (resp) p.rep.push({ a: p.a, t: '@' + (clean(P.name) || 'you') + ' ' + resp, at: at + R.int(3, 40), l: R.int(30, 4000), hint: p.hint });
    // the fallout, when there is one
    if (tone === 'eyes' || tone === 'clapback' || tone === 'trash') {
      var C = Batch(st, 'rp:' + p.id, at + 20, at + 240); C.season = st.season; C.week = 0; C.opp = T;
      var M = { me: P.name, h: a.handle || '', n: a.name || '' };
      if (tone === 'eyes') post(C, 'okafor', 'rum', fill('{me} answered a rumor about his own future with 👀. People around the {T} did not love it, I\'m told.', Object.assign(M, { T: T.name })), { q: p.id, k: 'report', ab: ['me', 't:' + T.id], g: ['me'], x: { rumor: 1 }, mag: 1.8 });
      if (tone === 'clapback') post(C, C.R.pick(['memes', 'bench']), 'meme', fill('{me} vs. @{h} is the beef we didn\'t know we needed 🍿', M), { q: p.id, k: 'meme', ab: ['me'], g: ['me'], mag: 1.6 });
      if (tone === 'trash') post(C, 'htv', 'news', fill('{me} isn\'t letting it go. 👀 Next meeting can\'t come soon enough.', M), { q: p.id, k: 'final', ab: ['me'], g: ['me'], mag: 1.5 });
      commit(C);
    }
    var more = q.r > 6 && !q.rw ? replyCallout(st, q, at) : '';
    if (more) eff = eff ? eff + ' · ' + more : more;
    w.my.ax.unshift({ k: 'reply', id: p.id, tone: tone, fx: eff, at: at }); w.my.ax.length = Math.min(w.my.ax.length, 12);
    return { post: p, fx: eff };
  }
  // ------------------------------------------------------------------ reading the feed
  var TABS = { home: null, fol: null, news: 'news', ana: 'ana', meme: 'meme', rum: 'rum' };
  function feed(st, tab, n, before) {
    try { rxRefresh(st); } catch (e) { warn(e); }
    var w = mem(st), c = TABS[tab || 'home'], fl = tab === 'fol' ? w.my.fl : null, out = [];
    for (var i = 0; i < w.posts.length && out.length < (n || 25); i++) {
      var p = w.posts[i];
      if (before != null && !(p.at < before.at || (p.at === before.at && p.id < before.id))) continue;
      if (c && p.c !== c) continue;
      if (fl && p.a !== 'me' && !fl[p.a]) continue;   // v32 Following: the people you follow, and you
      if (p.tm && !fl && !w.my.fl[p.a]) continue;      // v32 other teams' routine posts: only for teams you follow
      out.push(p);
    }
    return out;
  }
  function tagName(st, g) {
    if (g === 'me') return '#' + (clean(st.player.nickname || '') || clean(st.player.name));
    if (/^t:/.test(g)) { var t = SimM().team(st, g.slice(2)); return t ? teamTag(t) : null; }
    if (/^p:/.test(g)) { var p = findAnyP(st, g.slice(2)); return p ? '#' + clean(p.nickname && (p.superstar || p.star) ? p.nickname : p.name) : null; }
    return g;
  }
  function trending(st, k) {
    var w = mem(st), now = w.now, cnt = {};
    w.posts.forEach(function (p) {
      if (now - p.at > 4 * DAY) return;
      (p.g || []).forEach(function (g) { var nm = tagName(st, g); if (!nm) return; var x = cnt[nm] = cnt[nm] || { tag: nm, n: 0, eng: 0, key: g }; x.n++; x.eng += (p.l || 0) + (p.rt || 0) * 3 + (p.rp || 0) * 2; });
    });
    return Object.keys(cnt).map(function (x) { return cnt[x]; }).sort(function (a, b) { return b.eng - a.eng; }).slice(0, k || 5)
      .map(function (x) { x.posts = bigNum(Math.round(x.eng * 0.9 + x.n * 140)); return x; });
  }
  function byTag(st, tag, n) {
    var w = mem(st), out = [];
    for (var i = 0; i < w.posts.length && out.length < (n || 30); i++) { var p = w.posts[i]; if ((p.g || []).some(function (g) { return tagName(st, g) === tag; }) || p.t.indexOf(tag) >= 0) out.push(p); }
    return out;
  }
  function profile(st, aid) {
    var w = mem(st), a = acct(st, aid, (function () { for (var i = 0; i < w.posts.length; i++) if (w.posts[i].a === aid && w.posts[i].hint) return w.posts[i].hint; return null; })()); if (!a) return null;
    var S = SimM(), posts = [], ment = [], tag = aid === 'me' ? 'me' : aid;
    w.posts.forEach(function (p) {
      if (p.a === aid) posts.push(p);
      else if ((p.rep || []).some(function (r) { return r.a === aid; })) { if (aid === 'me') posts.push(p); }
      else if (p.ab && p.ab.indexOf(tag) >= 0 && ment.length < 30) ment.push(p);
    });
    var stats = [], d = st.dyn;
    if (a.host && d && d.rec && d.rec[a.host]) { var r = d.rec[a.host], al = d.all[a.host]; stats.push(['Picks this season', r[0] + '-' + r[1]], ['All-time', al[0] + '-' + al[1]]); if (a.host === 'tripp' && d.gag && d.gag.tt) stats.push(['Tripp\'s Takes', d.gag.tt[0] + '-' + d.gag.tt[1]]); if (a.host === 'duke' && d.gag && d.gag.vault) stats.push(['The Vault', d.gag.vault[0] + '-' + d.gag.vault[1]]); }
    if (w.cred[aid]) stats.push(['Rumors right / wrong', w.cred[aid][0] + ' / ' + w.cred[aid][1]]);
    if (aid === 'larry' && w.arc.larry) stats.push(['Locks this season', w.arc.larry.w + '-' + w.arc.larry.l]);
    if (a.tier === 'team') { var t = S.team(st, a.tid); if (t) stats.push(['Record', recStr({ S: S, st: st }, t.id)], ['Coach', t.coach ? t.coach.name : '-'], ['GM', t.gm ? t.gm.name : '-']); }
    if (a.pid || aid === 'me') { var pl = aid === 'me' ? st.player : findAnyP(st, a.pid), av = pl ? S.seasonAvg(st, aid === 'me' ? { isMe: true } : pl) : null; if (av) stats.push(['This season', f1(av.pts) + ' PTS · ' + f1(av.reb) + ' REB · ' + f1(av.ast) + ' AST']); if (pl && pl.nickname) stats.push(['Nickname', '"' + pl.nickname + '"']); }
    return { a: a, posts: posts.slice(0, 40), ment: ment, stats: stats };
  }
  function unread(st) { var w = mem(st), n = 0; for (var i = 0; i < w.posts.length; i++) if (w.posts[i].id > w.seen) n++; return n; }
  function markSeen(st) { var w = mem(st); w.seen = w.n; }


  // ------------------------------------------------------------------ search: every account on the app
  // Teams, beat writers, the cast, the recurring fans, every player in the league (players who never post still have a page)
  // and anyone who has posted and since left the league.
  function directory(st) {
    var w = mem(st), out = [], seen = {};
    var add = function (id, hint) { if (seen[id]) return; var a = acct(st, id, hint); if (!a) return; seen[id] = 1; out.push(a); };
    if (!st.commish) add('me');
    st.league.teams.forEach(function (t) { add('t:' + t.id); add('b:' + t.id); });
    Object.keys(CAST).forEach(function (k) { add(k); });
    add('loyal');
    Object.keys(FANS).forEach(function (k) { if (!st.commish || (k !== 'mestan' && k !== 'hater')) add('f:' + k); });
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { add('p:' + p.id); }); });
    try { var LV = window.HR && window.HR.Love; if (LV && LV.dirIds) LV.dirIds(st).forEach(function (id) { add(id); }); } catch (e) { warn(e); }   // v46 the Findr celebrities
    (st.fo && st.fo.pool || []).forEach(function (p) { add('p:' + p.id); });
    w.posts.forEach(function (p) { if (!seen[p.a]) add(p.a, p.hint); });
    return out;
  }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function search(st, q, n, dir) {
    var Q = norm(String(q || '').replace(/^@/, '')), Qh = Q.replace(/ /g, '');
    if (!Q) return [];
    var res = [];
    (dir || directory(st)).forEach(function (a) {
      var nm = norm(a.name), h = norm(a.handle).replace(/ /g, ''), extra = norm(a.title || '');
      var t = a.tid != null && (a.tier === 'team' || a.tier === 'player') ? SimM().team(st, a.tid) : null, tn = t ? norm(t.city + ' ' + t.name + ' ' + t.abbr) : '';
      var sc = 0;
      if (nm === Q || h === Qh) sc = 100;
      else if (nm.indexOf(Q) === 0 || h.indexOf(Qh) === 0) sc = 80;
      else if ((' ' + nm).indexOf(' ' + Q) >= 0) sc = 65;
      else if (nm.indexOf(Q) >= 0 || h.indexOf(Qh) >= 0) sc = 45;
      else if (a.tier === 'team' && tn.indexOf(Q) >= 0) sc = 60;
      else if (extra && extra.indexOf(Q) >= 0) sc = 30;
      else if (a.tier === 'player' && Q.length >= 3 && tn && (' ' + tn).indexOf(' ' + Q) >= 0) sc = 12;
      if (!sc) return;
      sc += Math.log(1 + (a.fol || 0)) / 3 + (a.id === 'me' ? 4 : 0) + (a.ver === 'gold' ? 3 : a.ver ? 1.5 : 0);
      res.push({ a: a, sc: sc });
    });
    res.sort(function (x, y) { return y.sc - x.sc; });
    return res.slice(0, n || 30).map(function (x) { return x.a; });
  }
  // the suggestions you see before you type: your team, its three best players, and the two directory pages
  // ---- v32 following (Shine: "a follow button next to the usernames and a Following tab")
  function follow(st, aid) {
    var w = mem(st); if (!aid || aid === 'me' || !acct(st, aid)) return false;
    if (w.my.fl[aid]) delete w.my.fl[aid]; else w.my.fl[aid] = 1;
    return !!w.my.fl[aid];
  }
  function follows(st, aid) { return !!mem(st).my.fl[aid]; }
  function followList(st) { var fl = mem(st).my.fl; return Object.keys(fl).map(function (k) { return acct(st, k); }).filter(Boolean); }
  function suggest(st) {
    var S = SimM(), T = S.myTeam(st), out = { team: null, mates: [] };
    if (!T || st.commish) return out;
    out.team = acct(st, 't:' + T.id);
    out.mates = T.roster.slice().sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); }).slice(0, 3).map(function (p) { var a = acct(st, 'p:' + p.id); if (a) a.ovr = p.ovr; return a; }).filter(Boolean);
    return out;
  }
  function teamsList(st) {
    var S = SimM(), T = S.myTeam(st), C = { S: S, st: st };
    return st.league.teams.slice().sort(function (a, b) { return (a.city + a.name).localeCompare(b.city + b.name); }).map(function (t) {
      var a = acct(st, 't:' + t.id); a.rec = recStr(C, t.id); a.mine = !st.commish && !!T && T.id === t.id; return a;
    });
  }
  function top25(st) {
    var S = SimM(), T = S.myTeam(st);
    return (S.leagueLeaders(st) || []).filter(function (x) { return x.rank <= 25; }).map(function (x) {
      var me = !!x.player.isMe, a = acct(st, me ? 'me' : 'p:' + x.player.id); if (!a) return null;
      a.rank = x.rank; a.ovr = x.player.ovr; a.abbr = x.team ? x.team.abbr : ''; a.pos = x.player.position || x.player.pos || ''; a.mate = !st.commish && !me && !!T && !!x.team && x.team.id === T.id; a.me = me;
      return a;
    }).filter(Boolean);
  }

  var Tweeter = { afterGame: afterGame, sync: sync, feed: feed, follow: follow, follows: follows, followList: followList, trending: trending, byTag: byTag, profile: profile, get: function (st, id) { return byId(mem(st), id); },
    like: like, replyOpts: replyOpts, reply: userReply, prompts: prompts, compose: compose, unread: unread, notice: takeNotice, markSeen: markSeen,
    acct: acct, hasAcct: hasAcct, ago: ago, stamp: stamp, mem: mem, tagName: tagName, directory: directory, search: search, suggest: suggest, teamsList: teamsList, top25: top25, money: money, bigNum: bigNum, CAST: CAST, extPosts: extPosts,
    rxWatch: function (fn) { rxWatch = fn || null; } };   // v84 tests: (post, plan) for every post the crowd answers
  if (typeof window !== 'undefined') { window.HR = window.HR || {}; window.HR.Tweeter = Tweeter; }
  if (typeof module !== 'undefined' && module.exports) module.exports = Tweeter;
})();
