// Hardwood Rise — HR.Sim v2: career state, 30-team league with full rosters + coaches, 13 attributes,
// archetypes, progression and the interactive GameSession.
// Plain script, no DOM (storage adapter in browsers, localStorage fallback in Node). Also runs in Node via require().
if (typeof window !== 'undefined') { window.HR = window.HR || {}; }

(function () {
  'use strict';

  var SAVE_KEY = 'hardwood-rise-v3';
  var CM_KEY = 'hardwood-rise-commish-v1';   // v66: the commissioner league is its own save; your career is never touched
  var ATTR_KEYS = ['layup', 'dunk', 'inside', 'mid', 'three', 'ft', 'dribble', 'pass', 'reb', 'perD', 'intD', 'steal', 'block'];
  var ATTR_LABELS = { layup: 'Layup', dunk: 'Dunk', inside: 'Inside Finishing', mid: 'Mid Range', three: 'Three Pointer',
    ft: 'Free Throw', dribble: 'Dribbling', pass: 'Pass Accuracy', reb: 'Rebound', perD: 'Perimeter Defence',
    intD: 'Interior Defence', steal: 'Steal', block: 'Block' };
  var ATTR_GROUPS = { Finishing: ['layup', 'dunk', 'inside'], Shooting: ['mid', 'three', 'ft'],
    Playmaking: ['dribble', 'pass'], Defence: ['perD', 'intD', 'steal', 'block'], Rebounding: ['reb'] };
  var POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];
  var HAIRS = ['buzz', 'afro', 'flat', 'braids', 'mohawk', 'bald', 'long', 'puffs'];   // what the dice pick from; looks.js (v115) turns each into one of its family
  var HAIR_COLORS = ['#1a1a1a', '#3b2416', '#5a3a22', '#8a5a2b', '#d9a441', '#c2452d', '#e8e4da', '#3a5fcd'];
  var SHOE_COLORS = ['#f4f1ff', '#14122b', '#ff5a4e', '#2ec4b6', '#ffd23f', '#3a6df0', '#8e44ad', '#e8702a', '#1f9e6e'];
  var HEIGHT_MIN = 68, HEIGHT_MAX = 88, WEIGHT_MIN = 160, WEIGHT_MAX = 300;
  var ATTR_MIN = 25, ATTR_MAX = 99;
  var REG_GAMES = 82, PACE_GAMES = 24;   // v74: an 82-game season; per-game progress was balanced on 24 (seasonPace)
  var SP_PER_LEVEL = 3;
  var UP_COST_HI = [2, 3];   // skill-point cost of +1 at 75-89 / 90+ (v3: 3 / 4)
  var N_SUPER = 15;
  var NON_SUPER_MAX = 85;     // generated (non-superstar) players never exceed this OVR at creation

  // ------------------------------------------------------------------ RNG (mulberry32, state stored on game state)
  function rnd(st) {
    var t = (st.rng = (st.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function ri(st, a, b) { return a + Math.floor(rnd(st) * (b - a + 1)); }
  function pick(st, a) { return a[Math.floor(rnd(st) * a.length)]; }
  function chance(st, p) { return rnd(st) < p; }
  function gauss(st) { return (rnd(st) + rnd(st) + rnd(st) - 1.5) * 2; } // ~N(0,1), bounded ±3
  function shuffle(st, a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(st) * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function wpick(st, items, wf) {
    var tot = 0, i, ws = [];
    for (i = 0; i < items.length; i++) { var w = Math.max(0, wf(items[i])); ws.push(w); tot += w; }
    var r = rnd(st) * tot;
    for (i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0 && ws[i] > 0) return items[i]; }
    return items[items.length - 1];
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function sentences(s) { return cap(String(s).replace(/([.!?…] )([a-z])/g, function (_, x, y) { return x + y.toUpperCase(); })); }
  function fill(tpl, map) { return tpl.replace(/\{(\w+)\}/g, function (_, k) { return map[k] != null ? map[k] : ''; }); }
  function poss(n) { return /s$/.test(n) ? n + "'" : n + "'s"; }
  function sur(n) { var p = String(n).split(' '); return p[p.length - 1]; }
  function fmtClock(sec) { sec = Math.max(0, Math.round(sec)); var s = sec % 60; return Math.floor(sec / 60) + ':' + (s < 10 ? '0' : '') + s; }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  function fmtNum(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtHeight(inches) { inches = Math.round(inches || 0); return Math.floor(inches / 12) + "'" + (inches % 12) + '"'; }
  function fmtWeight(lb) { return Math.round(lb || 0) + ' lb'; }
  function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; }
  function ordinal(n) { var v = n % 100, s = (v >= 11 && v <= 13) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'); return n + s; }
  function strHash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ------------------------------------------------------------------ League data (all original / fictional)
  // [city, nickname, id abbr, primary, secondary, emblem, shown abbr?]
  // v24.3 (Shine): big markets got big-city names and small markets small-town names. The team id stays the original
  // abbr (saves, market sizes and the seed depend on it); the 7th field is the abbreviation shown when the city changed.
  var TEAM_DEFS = [
    ['Kestrel Point', 'Comets', 'KES', '#3a6df0', '#ffd23f', 0],
    ['Imperial Bay', 'Anchors', 'IRN', '#14213d', '#d4af37', 1, 'IMB'],
    ['Sunset Coast', 'Rattlers', 'RED', '#ff6b3d', '#4a1a78', 2, 'SUN'],
    ['Glenhaven', 'Owls', 'GLN', '#6b4fa0', '#2ec4b6', 3],
    ['Firefly Meadows', 'Volts', 'LUM', '#2d6a4f', '#ffe74c', 4, 'FFM'],
    ['Redwood Valley', 'Foxes', 'ASH', '#b5301f', '#f2e3c6', 5, 'RWV'],
    ['Calder Bay', 'Gulls', 'CAL', '#4fa3e0', '#f4f1ff', 6],
    ['Frostvale', 'Yetis', 'FRO', '#9fb8d0', '#2a2650', 7],
    ['Dunmore', 'Lanterns', 'DUN', '#ffb627', '#3d2c8d', 1],
    ['Brightwater', 'Herons', 'BRW', '#1f9e6e', '#f9e79f', 3],
    ['Emberfall', 'Rhinos', 'EMB', '#8e3b2f', '#d9893b', 2],
    ['Juniper Flats', 'Sundogs', 'JUN', '#d4a017', '#7a3e9d', 6],
    ['Saltmarsh', 'Krakens', 'SAL', '#0f5e63', '#9be564', 4],
    ['Cobalt Harbor', 'Tides', 'COB', '#1d3fa8', '#7fdbff', 6],
    ['Prairie Hollow', 'Bison', 'TAL', '#5a3a1a', '#e9c46a', 1, 'PRH'],
    ['Whispering Pines', 'Phantoms', 'VES', '#1b4332', '#c8b6ff', 7, 'WSP'],
    ['Millstone', 'Golems', 'GRA', '#b8432f', '#e0b85a', 2, 'MIL'],
    ['Port Solace', 'Corsairs', 'SOL', '#0b1e3f', '#e63946', 5],
    ['Thornwick', 'Stags', 'THW', '#2d6a4f', '#f1faee', 0],
    ['Tumbleweed Junction', 'Coyotes', 'CPL', '#c1662f', '#2aa198', 5, 'TWJ'],
    ['Starfall', 'Meteors', 'STF', '#14122b', '#ff9f1c', 0],
    ['Neon Heights', 'Wraiths', 'RAV', '#ff2bd6', '#21e6ff', 7, 'NEO'],
    ['Highcrest', 'Condors', 'HIC', '#9d0208', '#ffba08', 3],
    ['Blue Mesa', 'Scorpions', 'BLM', '#3a86ff', '#ffbe0b', 2],
    ['North Cape City', 'Narwhals', 'NOR', '#0b2a5b', '#9fd8ff', 6, 'NCC'],
    ['Silverlake', 'Stingrays', 'SLV', '#adb5bd', '#7209b7', 4],
    ['Oakhollow', 'Boars', 'OAK', '#606c38', '#dda15e', 1],
    ['Cypress Delta', 'Crocs', 'CYP', '#2a9d8f', '#e76f51', 5],
    ['Skyline City', 'Kites', 'ZEP', '#1e90ff', '#ff3e7f', 3, 'SKY'],
    ['Monte Sol', 'Monarchs', 'MOS', '#4b1d8f', '#f2c14e', 0, 'MTS']
  ];
  var START_TEAM = 'dun';
  // v64 (Shine: "the playoffs should work like the NBA playoffs"): two conferences of 15, fixed by team id (old saves too)
  var CONFS = ['East', 'West'];
  var CONF_OF = {};
  // (split snake-style down the opening league's ratings, so neither side starts stacked)
  ['gln', 'rav', 'nor', 'lum', 'mos', 'cob', 'jun', 'zep', 'fro', 'cpl', 'stf', 'ash', 'ves', 'emb', 'hic'].forEach(function (id) { CONF_OF[id] = 'East'; });
  ['blm', 'irn', 'sal', 'thw', 'oak', 'brw', 'tal', 'sol', 'kes', 'red', 'slv', 'dun', 'gra', 'cal', 'cyp'].forEach(function (id) { CONF_OF[id] = 'West'; });

  var FIRST = ['Jalen', 'Marcus', 'Kofi', 'Mateo', 'Hiro', 'Darius', 'Luka', 'Theo', 'Ade', 'Rafael', 'Malik', 'Soren',
    'Tobi', 'Andre', 'Kenta', 'Emeka', 'Nico', 'Isaiah', 'Bastien', 'Omar', 'Dante', 'Felix', 'Kwame', 'Jonah', 'Diego',
    'Ravi', 'Elijah', 'Kai', 'Samir', 'Tariq', 'Mikael', 'Chidi', 'Leo', 'Arjun', 'Xavier', 'Yusuf', 'Caleb', 'Ty',
    'Bruno', 'Idris', 'Wen', 'Paolo', 'Desmond', 'Aleksei', 'Femi', 'Hakim', 'Lior', 'Santiago', 'Tavita', 'Keoni',
    'Rashad', 'Jorge', 'Mamadou', 'Ousmane', 'Tomasz', 'Henrik', 'Anders', 'Rhys', 'Callum', 'Declan', 'Ezra', 'Silas',
    'Zion', 'Quincy', 'Reggie', 'Terrence', 'Vikram', 'Rohan', 'Anil', 'Jae-won', 'Min-jun', 'Takumi', 'Ryo', 'Haruto',
    'Bao', 'Minh', 'Alejandro', 'Joaquin', 'Emilio', 'Thiago', 'Gael', 'Matias', 'Ignacio', 'Kojo', 'Yaw', 'Kwesi',
    'Tunde', 'Segun', 'Obinna', 'Ikenna', 'Abdou', 'Cheikh', 'Moussa', 'Karim', 'Nabil', 'Amir', 'Darian', 'Cyrus',
    'Bram', 'Jasper', 'Milo', 'Otto', 'Lars', 'Viggo', 'Stellan', 'Dario', 'Enzo', 'Lorenzo', 'Matteo', 'Nikola',
    'Stefan', 'Milan', 'Dusan', 'Goran', 'Artem', 'Bogdan', 'Ilya', 'Mehmet', 'Emre', 'Kerem', 'Tane', 'Wiremu',
    'Manaia', 'Sione', 'Tevita', 'Koa', 'Makoa', 'Noa', 'Jamal', 'DeShawn', 'Trey', 'Jaylen', 'Cam', 'Bryce', 'Corey',
    'Damon', 'Elliot', 'Grady', 'Hollis', 'Jace', 'Keegan', 'Lamar', 'Marlon', 'Nate', 'Orlando', 'Percy', 'Roland',
    'Shane', 'Tyrell', 'Vernon', 'Wade', 'Xander', 'Yannick', 'Zeke', 'Ansel', 'Booker', 'Cedric', 'Dorian', 'Everett'];
  var LAST = ['Okoro', 'Haddad', 'Nakamura', 'Petrov', 'Adeyemi', 'Lindqvist', 'Moreau', 'Castillo', 'Kowalski',
    'Banerjee', "O'Rourke", 'Tanaka', 'Mensah', 'Rios', 'Novak', 'Achebe', 'Fonseca', 'Halloran',
    'Sato', 'Oyelaran', 'Brandt', 'Quispe', 'Abara', 'Whitlock', 'Nguyen', 'Szabo', 'Ferreira', 'Iwu', 'Marchetti',
    'Pryce', 'Yilmaz', 'Duarte', 'Kariuki', 'Holm', 'Reyes', 'Dragovic', 'Ashby', 'Chukwu', 'Laine',
    'Mahlangu', 'Varga', 'Toussaint', 'Bello', 'Kaur', 'Esposito', 'Rahimi', 'Mwangi', 'Crowe', 'Jovanovic', 'Amadi',
    'Lachance', 'Soto', 'Ndiaye', 'Hartley', 'Kaminski', 'Obi', 'Valdez', 'Strand', 'Asante', 'Fairweather', 'Zhou',
    'Boateng', 'Ivers', 'Kanoa', 'Romero', 'Sall', 'Petit', 'Aguilar', 'Nwosu', 'Kerrigan', 'Lund', 'Tshabalala',
    'Mercer', 'Osei', 'Bakker', 'Ferrante', 'Diallo', 'Hendricks', 'Ueda', 'Cardenas', 'Akintola', 'Frost',
    'Wainwright', 'Kalani', 'Mendez', 'Sokolov', 'Danjuma', 'Pike', 'Ibarra', 'Takeda', 'Ogunleye', 'Blackwood',
    'Ruiz', 'Halvorsen', 'Eze', 'Moreno', 'Ilunga', 'Park', 'Adebisi', 'Agbaje', 'Alvarado', 'Anand', 'Arriola',
    'Aziz', 'Balogun', 'Barros', 'Bekele', 'Bergstrom', 'Bianchi', 'Brennan', 'Calloway', 'Carvalho', 'Castro',
    'Chandra', 'Cisse', 'Coulibaly', 'Dalton', 'Desai', 'Dorsey', 'Dubois', 'Ekwueme', 'Escobar', 'Falk',
    'Fofana', 'Garrido', 'Gashi', 'Greaves', 'Gutierrez', 'Hargrove', 'Hayashi', 'Herrera', 'Hoang',
    'Iqbal', 'Ishikawa', 'Jankowski', 'Kader', 'Kamara', 'Kang', 'Karlsson', 'Keita', 'Koenig', 'Kuznetsov',
    'Langford', 'Ledesma', 'Lindgren', 'Lozano', 'Madu', 'Maldonado', 'Marsh', 'Matsuda', 'Mbatha', 'Medina',
    'Mihailov', 'Morales', 'Murakami', 'Nakashima', 'Navarro', 'Nkemelu', 'Nordin', 'Obuya', 'Ochoa', 'Odhiambo',
    'Okafo', 'Olsen', 'Onyango', 'Orozco', 'Ortega', 'Osterberg', 'Otieno', 'Palacios', 'Pellegrini', 'Pham',
    'Quarshie', 'Ramires', 'Rautio', 'Renner', 'Rossi', 'Saavedra', 'Salazar', 'Sandoval', 'Santana', 'Schuster',
    'Serrano', 'Shah', 'Sibanda', 'Solberg', 'Suarez', 'Sutherland', 'Tafari', 'Takahashi', 'Tembo',
    'Thorne', 'Toure', 'Trevino', 'Udeh', 'Uchenna', 'Urquhart', 'Vasquez', 'Vidal', 'Vukovic', 'Wakefield', 'Waweru',
    'Xiong', 'Yamada', 'Yeboah', 'Zamora', 'Zielinski', 'Bramwell', 'Cortland', 'Delgado', 'Ellsworth',
    'Fenwick', 'Galloway', 'Holbrook', 'Jessup', 'Kincaid', 'Lockhart', 'Merriweather', 'Northcutt',
    'Ozuna', 'Pennington', 'Radcliffe', 'Stroud', 'Tolliver', 'Underhill', 'Vandermeer', 'Yardley',
    'Fa\'alogo', 'Tuilagi', 'Mataele', 'Kealoha', 'Mahoe', 'Tangitau', 'Ruatara', 'Ngata', 'Parata', 'Horomona', 'Okonjo', 'Ashcombe', 'Revell', 'Sundqvist', 'Achterberg', 'Pacheco', 'Nyambura'];
  var COACH_FIRST = ['Gordon', 'Harlan', 'Vivian', 'Ruth', 'Bernard', 'Otis', 'Marguerite', 'Clement', 'Delphine', 'Augustus',
    'Rosalind', 'Walt', 'Bev', 'Ignatius', 'Odette', 'Mortimer', 'Hollis', 'Lucille', 'Raymond', 'Theodora', 'Ambrose',
    'Glenda', 'Rufus', 'Cornelius', 'Imelda', 'Benedikt', 'Svetlana', 'Takeshi', 'Adaeze', 'Esteban', 'Farouk', 'Ingrid',
    'Mustafa', 'Paloma', 'Kwabena', 'Ines', 'Sergei', 'Hamish', 'Lorraine', 'Fitzgerald'];
  var NICKNAMES = ['Ice', 'Showtime', 'The Professor', 'Hammer', 'Smooth', 'Downtown', 'The Wall', 'Spider', 'Bulldozer',
    'Mr. Clutch', 'Lightning', 'The Mayor', 'Big Ticket', 'Silent Assassin', 'Afterburner', 'The Architect', 'Vapor',
    'Sledge', 'Comet', 'Night Train'];

  // Hand-written league superstars (original names). ovr is their starting rating (v5: what each body can reach under
  // TOTAL_MAX: compact guards and true bigs peak a little higher than in-between wings and forwards). ws = wingspan.
  var SUPERSTARS = [
    { first: 'Jericho', last: 'Vance', nick: 'The Verdict', pos: 'SF', h: 79, w: 215, ws: 84, flavor: 'twoway', spike: null, ovr: 89, age: 27, num: 1,
      look: { hair: 'flat', hairColor: '#1a1a1a', beard: true, headband: null, shoes: '#14122b', skin: 4 } },
    { first: 'Kingston', last: 'Blaze', nick: 'Kingpin', pos: 'SG', h: 78, w: 208, ws: 81, flavor: 'bucket', spike: 'ft', ovr: 91, age: 26, num: 0,
      look: { hair: 'braids', hairColor: '#1a1a1a', beard: true, headband: '#ffd23f', shoes: '#ffd23f', skin: 3 } },
    { first: 'Atlas', last: 'Brandvold', nick: 'The Titan', pos: 'C', h: 87, w: 288, ws: 95, flavor: 'reaper', spike: 'reb', ovr: 90, age: 28, num: 55,
      look: { hair: 'long', hairColor: '#d9a441', beard: true, headband: null, shoes: '#3a6df0', skin: 1 } },
    { first: 'Dashiell', last: 'Quintero', nick: 'Dash', pos: 'PG', h: 74, w: 184, ws: 77, flavor: 'general', spike: 'dribble', ovr: 93, age: 25, num: 3,
      look: { hair: 'buzz', hairColor: '#1a1a1a', beard: false, headband: '#2ec4b6', shoes: '#ff5a4e', skin: 2 } },
    { first: 'Orion', last: 'Castellanos', nick: 'Starboy', pos: 'SF', h: 79, w: 214, ws: 81, flavor: 'splash', spike: 'dunk', ovr: 89, age: 23, num: 11,
      look: { hair: 'puffs', hairColor: '#e8e4da', beard: false, headband: null, shoes: '#ffd23f', skin: 3 } },
    { first: 'Ezekiel', last: 'Holloway', nick: 'Big Zeke', pos: 'C', h: 83, w: 282, ws: 88, flavor: 'bully', spike: 'reb', ovr: 91, age: 30, num: 34,
      look: { hair: 'afro', hairColor: '#1a1a1a', beard: true, headband: '#f4f1ff', shoes: '#f4f1ff', skin: 5 } },
    { first: 'Cassius', last: 'Delacroix', nick: 'Silk', pos: 'SG', h: 77, w: 198, ws: 79, flavor: 'maestro', spike: 'pass', ovr: 91, age: 29, num: 8,
      look: { hair: 'long', hairColor: '#1a1a1a', beard: false, headband: null, shoes: '#8e44ad', skin: 2 } },
    { first: 'Thaddeus', last: 'Nwankwo', nick: 'Thunderclap', pos: 'PF', h: 81, w: 238, ws: 88, flavor: 'lob', spike: 'block', ovr: 87, age: 24, num: 32,
      look: { hair: 'mohawk', hairColor: '#ffd23f', beard: false, headband: null, shoes: '#3a6df0', skin: 5 } },
    { first: 'Jaxon', last: 'Ridley', nick: 'Jetpack', pos: 'PG', h: 71, w: 170, ws: 74, flavor: 'pocket', spike: 'pass', ovr: 92, age: 24, num: 2,
      look: { hair: 'buzz', hairColor: '#e8702a', beard: false, headband: '#e8702a', shoes: '#e8702a', skin: 3 } },
    { first: 'Dmitri', last: 'Volkonsky', nick: 'The Glacier', pos: 'C', h: 85, w: 238, ws: 87, flavor: 'unicorn', spike: 'three', ovr: 88, age: 26, num: 7,
      look: { hair: 'buzz', hairColor: '#e8e4da', beard: false, headband: '#f4f1ff', shoes: '#2ec4b6', skin: 0 } },
    { first: 'Malachi', last: 'Sterling', nick: 'Midnight', pos: 'SG', h: 77, w: 204, ws: 81, flavor: 'iso', spike: 'three', ovr: 90, age: 28, num: 12,
      look: { hair: 'bald', hairColor: '#1a1a1a', beard: true, headband: '#14122b', shoes: '#14122b', skin: 5 } },
    { first: 'Amari', last: 'Whitfield', nick: 'Ghost', pos: 'PG', h: 76, w: 190, ws: 82, flavor: 'ankles', spike: 'steal', ovr: 90, age: 22, num: 5,
      look: { hair: 'long', hairColor: '#e8e4da', beard: false, headband: '#f4f1ff', shoes: '#f4f1ff', skin: 4 } },
    { first: 'Rocco', last: 'Valentino', nick: 'Wrecking Ball', pos: 'PF', h: 80, w: 268, ws: 85, flavor: 'glass', spike: 'inside', ovr: 88, age: 31, num: 44,
      look: { hair: 'bald', hairColor: '#3b2416', beard: true, headband: null, shoes: '#ff5a4e', skin: 1 } },
    { first: 'Kenji', last: 'Moriyama', nick: 'Katana', pos: 'SG', h: 76, w: 192, ws: 83, flavor: 'sentinel', spike: 'steal', ovr: 89, age: 27, num: 9,
      look: { hair: 'buzz', hairColor: '#1a1a1a', beard: false, headband: '#ff5a4e', shoes: '#14122b', skin: 1 } },
    { first: 'Phoenix', last: 'Abernathy', nick: 'Rise', pos: 'SF', h: 79, w: 212, ws: 85, flavor: 'slasher', spike: 'dunk', ovr: 87, age: 21, num: 23,
      look: { hair: 'afro', hairColor: '#c2452d', beard: false, headband: '#ffd23f', shoes: '#e8702a', skin: 4 } }
  ];

  var COACH_STYLES = [
    { id: 'pace', name: 'Pace & Space', desc: 'Push the tempo, spread the floor, fire away from deep.', pace: 1.05, three: 0.05 },
    { id: 'grit', name: 'Grit & Grind', desc: 'Defence first. Ugly wins count the same.', pace: 0.93, three: -0.03 },
    { id: 'motion', name: 'Motion Offense', desc: 'Cut, screen, share. Nobody holds the ball for long.', pace: 1.0, three: 0.01 },
    { id: 'iso', name: 'Star Iso', desc: 'Get the ball to the best player and clear out.', pace: 0.97, three: 0, star: 1.3 },
    { id: 'inside', name: 'Inside Out', desc: 'Pound it into the post, then kick it to the shooters.', pace: 0.97, three: -0.03 },
    { id: 'press', name: 'Full-Court Press', desc: 'Pressure for 48 minutes and live off turnovers.', pace: 1.04, three: 0 },
    { id: 'run', name: 'Run & Gun', desc: 'First good look, take it. Track-meet basketball.', pace: 1.09, three: 0.03 },
    { id: 'towers', name: 'Twin Towers', desc: 'Two bigs at all times. Own the paint and the glass.', pace: 0.95, three: -0.05 },
    { id: 'positionless', name: 'Positionless', desc: 'Five players who can all dribble, pass and shoot.', pace: 1.02, three: 0.03 },
    { id: 'chess', name: 'Half-Court Chess', desc: 'Slow it down, run sets, win the matchups.', pace: 0.92, three: 0 }
  ];
  var COACH_BIOS = ['Former point guard with 20 years on the sideline.', 'Ex-sharpshooter who still hits threes in practice.',
    'Rose from video coordinator to the big chair.', 'Old-school motivator with a booming voice.', 'Analytics guru who lives in the film room.',
    'Two-time title winner as an assistant.', 'Retired centre who teaches footwork like poetry.', 'Never played pro — out-worked everyone instead.',
    'Players say they would run through a wall for this coach.', 'Calm, quiet, and impossible to rattle.',
    'Known for marathon practices and spotless shoes.', 'Former overseas star who coached on three continents.'];

  // ------------------------------------------------------------------ Body & attribute model
  var POS_W = { // OVR weights by position
    PG: [1, 0.3, 0.4, 1, 1.1, 0.5, 1.4, 1.5, 0.4, 1, 0.3, 0.8, 0.2],
    SG: [1, 0.5, 0.5, 1.2, 1.4, 0.6, 1, 0.7, 0.4, 1, 0.3, 0.8, 0.3],
    SF: [1, 0.7, 0.8, 1, 1, 0.5, 0.8, 0.7, 0.7, 1, 0.6, 0.6, 0.5],
    PF: [0.8, 0.8, 1.3, 0.8, 0.6, 0.4, 0.4, 0.5, 1.3, 0.6, 1.2, 0.4, 1],
    C: [0.6, 0.9, 1.5, 0.4, 0.3, 0.4, 0.2, 0.5, 1.5, 0.4, 1.5, 0.3, 1.4]
  };
  var POS_H = { PG: 74.5, SG: 77, SF: 79, PF: 81, C: 83.8 };     // mean height (in)
  var POS_HSD = { PG: 1.7, SG: 1.4, SF: 1.3, PF: 1.3, C: 1.4 };
  var POS_WB = { PG: -2, SG: 0, SF: 2, PF: 6, C: 10 };            // weight bias vs height norm (lb)
  // Wingspan (contract v5): look.wingspanIn, ape index = wingspan - height, allowed -2 ... +10 (66"-98" overall), typical +4.
  var APE_DEF = 4, APE_MIN = -2, APE_MAX = 10, WS_MIN = 66, WS_MAX = 98;
  function wsRange(h) { return [Math.max(WS_MIN, h + APE_MIN), Math.min(WS_MAX, h + APE_MAX)]; }
  // typical NBA weight for a height (6'1" 178, 6'6" 213, 7'0" 255)
  function expWeight(h) { return 185 + (h - 74) * 7; }
  function normLook(look, pos) {
    var L = look || {};
    var h = Math.round(+L.heightIn), w = Math.round(+L.weightLb), ws = Math.round(+L.wingspanIn);
    if (!isFinite(h) || !h) h = Math.round(POS_H[pos] || 78);
    h = clamp(h, HEIGHT_MIN, HEIGHT_MAX);
    if (!isFinite(w) || !w) w = Math.round(expWeight(h) + (POS_WB[pos] || 0));
    w = clamp(w, WEIGHT_MIN, WEIGHT_MAX);
    var r = wsRange(h);
    if (!isFinite(ws) || !ws) ws = h + APE_DEF;
    ws = clamp(ws, r[0], r[1]);
    return { h: h, w: w, ws: ws, ape: ws - h };
  }
  // ---- v11.11 (Shine): Speed and Strength, worked out from the body (never stored, so every save has them).
  // Body type comes from weight against the typical weight for the height: lean / athletic / stocky / heavy.
  // Lighter, shorter, leaner = faster. Heavier, thicker = stronger. Skills nudge each a little (athletes are quicker,
  // post players and interior defenders a bit stronger).
  var BUILDS = [['lean', -15], ['athletic', 10], ['stocky', 25], ['heavy', 999]];
  var BUILD_MID = { lean: -24, athletic: -2, stocky: 17, heavy: 34 };   // lb vs typical, for picking a body type in the creator
  function buildOf(h, w) { var dw = w - expWeight(h); for (var i = 0; i < BUILDS.length; i++) if (dw < BUILDS[i][1]) return BUILDS[i][0]; return 'heavy'; }
  // v107: ath is his Athleticism next to what his overall promises (tools.js): two men in the same body are not equally fast
  function physicals(look, attrs, pos, ath) {
    var b = normLook(look, pos), a = attrs || {}, dw = b.w - expWeight(b.h);
    var at = function (k) { var v = +a[k]; return isFinite(v) && v > 0 ? v : 60; };
    var quick = (at('layup') + at('dunk') + at('perD') + at('steal')) / 4;
    // v61.2 (Shine: "I had a 7'2 230 guy faster than my 6'10 230 guy, at certain heights or weights there should be
    // thresholds"): being heavy for your frame still costs, but being light for it only helps up to a point (15 lb, then
    // barely), every inch past 6'9" costs more, and height sets a ceiling no diet gets past. A taller build at the same
    // weight is never the faster one
    var wt = dw > 0 ? -dw * 0.35 : -Math.max(dw, -15) * 0.2 - Math.min(0, dw + 15) * 0.06;
    var speed = 75 - (b.h - 78) * 1.6 - Math.max(0, b.h - 81) * 1.2 + wt + (quick - 65) * 0.35 + (ath ? ath * 5 : 0);
    speed = Math.min(speed, 99 - Math.max(0, b.h - 76) * 2.3);
    var strength = 60 + (b.w - 215) * 0.35 + dw * 0.25 + (b.h - 78) * 0.6 + ((at('inside') + at('intD')) / 2 - 65) * 0.15;
    return { build: buildOf(b.h, b.w), speed: look && look.cmSpeed != null ? look.cmSpeed : Math.round(clamp(speed, 40, 99)),
      strength: look && look.cmStrength != null ? look.cmStrength : Math.round(clamp(strength, 35, 99)) };
  }
  function weightForBuild(h, build) { return clamp(Math.round(expWeight(h) + (BUILD_MID[build] || 0)), WEIGHT_MIN, WEIGHT_MAX); }
  function apeIndex(look) { var b = normLook(look); return b.ape; }
  function fmtApe(n) { n = Math.round(n || 0); return (n >= 0 ? '+' : '−') + Math.abs(n); }

  // ---- Career caps from the BODY (contract v5) — an additive scouting model, NBA-2K-builder style.
  // Reference frame: 6'6", typical weight for the height (213 lb), wingspan +4. For every attribute:
  //   raw = REF + TALL*inchesAbove6'6" + BIG*inchesAbove6'10" + SHORT*inchesBelow6'6" + BULK*(lb over typical-for-height)/10
  //             + MASS*(lb over 215)/10 + APE*(ape index - 4) + ROLE[pos]
  //   cap = raw up to 90; 90-100 counts 60% (raw 100 -> 96); past 100 only 30% (97 needs raw 103.3, 99 needs raw 110),
  //   so a 99 cap takes a body truly built for that skill. Range 40..99.
  // Diminishing returns at the extremes: inches past 7'0" or below 6'2" count 60%; bulk past +-20 lb and absolute
  // weight past -10 lb / +20 lb for the frame, and absolute weight below 195 / above 255, count 50% (being huge or tiny
  // keeps helping, but less).
  //  TALL  : length — boards, blocks, paint D, finishing over people; costs handle, lateral quickness, touch
  //  BIG   : extra cost per inch past 6'10" for the skills that need guard feet (handle, perimeter D, steals, touch)
  //  SHORT : low centre of gravity — handle, quick hands, finesse; costs everything above the rim
  //  BULK  : weight for the frame — strength inside and on the glass; costs quickness, handle, hops and touch
  //  MASS  : absolute weight — banging in the post / boxing out (a 6'1" 210 guard is bulky, but still light inside)
  //  APE   : arm length — deflections, contests, blocks, boards; long levers make a jumper harder to repeat
  // Index order of each row: [REF, TALL, BIG, SHORT, BULK, MASS, APE]
  //  (BIG is EXTRA per inch above 6'10": a 6'8" wing keeps most of a guard's feet, a 7-footer does not)
  var BODY_FX = {
    layup:   [91.5, -0.6, -1.0,  0.0, -1.1, -1.0,  0.3],
    dunk:    [88.0,  1.1,  0.0, -3.0, -0.5,  0.8,  0.5],
    inside:  [73.5,  1.8,  0.0, -0.6,  2.2,  2.6,  0.5],
    mid:     [95.2, -1.0, -1.6, -0.6, -1.5, -0.8, -1.5],
    three:   [95.7, -1.2, -1.8,  0.3, -2.0, -1.0, -1.9],
    ft:      [97.3, -1.6, -1.6,  0.2, -1.5, -0.8, -1.6],
    dribble: [89.0, -2.0, -3.0,  1.9, -2.0, -1.5, -1.0],
    pass:    [88.0, -0.5, -0.6,  1.2, -0.5, -0.5,  0.0],
    reb:     [70.5,  3.2,  0.0, -1.1,  2.0,  1.6,  1.6],
    perD:    [87.6, -1.5, -3.5, -0.2, -1.2, -1.2,  2.3],
    intD:    [65.5,  3.2,  0.0, -0.75, 2.5,  2.6,  1.0],
    steal:   [85.0, -1.5, -4.0,  1.0, -2.0, -1.0,  1.9],
    block:   [67.0,  4.3,  0.0, -3.0, -0.5,  0.5,  2.75]
  };
  // small role adjustments: what the position asks you to practise every day
  var POS_ROLE = {
    PG: { pass: 5, dribble: 2, steal: 1, ft: 1, block: -2, intD: -2, reb: -2, inside: -2, dunk: -2 },
    SG: { three: 1, mid: 1, layup: 1, dribble: 1, pass: -2, inside: -1, block: -1, intD: -1 },
    SF: { perD: 1, dunk: 1 },
    PF: { reb: 2, intD: 3, inside: 3, block: 1, dunk: 1, dribble: -3, steal: -1, perD: -1, three: -4 },
    C: { block: 4, intD: 4, reb: 3, inside: 3, dunk: 1, three: -3, mid: -2, ft: -1, dribble: -4, perD: -4, steal: -4, pass: -4 }
  };
  var CAP_MIN = 40, CAP_KNEE = 90, CAP_KNEE_SLOPE = 0.6;
  function normPos(pos) { return POSITIONS.indexOf(pos) >= 0 ? pos : 'SF'; }
  function bodyTerms(look, pos) {
    var b = normLook(look, pos);
    return { tall: soft(b.h - 78, 0, 6), big: soft(b.h - 82, 0, 2), short: soft(78 - b.h, 0, 4), bulk: soft2((b.w - expWeight(b.h)) / 10, -1, 2),
      mass: soft2((b.w - 215) / 10, -2, 4), ape: b.ape - APE_DEF };
  }
  // diminishing returns past a threshold: x up to `knee` counts fully, beyond it 60% (soft) / 50% (soft2, both ends)
  function soft(x, lo, knee) { x = Math.max(lo, x); return x <= knee ? x : knee + (x - knee) * 0.6; }
  function soft2(x, lo, hi) { return x < lo ? lo + (x - lo) * 0.5 : x > hi ? hi + (x - hi) * 0.5 : x; }
  function bodyDelta(T, key) {
    var c = BODY_FX[key];
    return c[1] * T.tall + c[2] * T.big + c[3] * T.short + c[4] * T.bulk + c[5] * T.mass + c[6] * T.ape;
  }
  function kneeVal(raw) { return raw <= CAP_KNEE ? raw : raw <= 100 ? CAP_KNEE + (raw - CAP_KNEE) * CAP_KNEE_SLOPE : 96 + (raw - 100) * 0.3; }
  function kneeCap(raw) { return clamp(Math.round(kneeVal(raw)), CAP_MIN, 99); }
  // Every frame has a ceiling; the body decides WHERE it is. The body's 6 best skills (only those) are shifted by one
  // number so their mean cap closes 75% of its gap up to CEIL_TARGET (50% of the gap down when above it): an in-between
  // 6'8" wing gets real 92-94 strengths instead of nine 88s, a specialist frame is trimmed a little. Its weak skills are
  // untouched, so the trade-offs stay the body's own (the 7th/8th best get half the shift).
  var CEIL_TARGET = 94, CEIL_UP = 0.75, CEIL_DOWN = 0.5, CEIL_N = 6, capCache = {}, capCacheN = 0;
  function bodyCaps(look, pos) {
    var b = normLook(look, pos || 'SF'), key = b.h + '|' + b.w + '|' + b.ws + '|' + (pos || '');
    if (capCache[key]) return capCache[key];
    var T = bodyTerms(look, pos || 'SF'), raw = {}, role = (pos && POS_ROLE[pos]) || {};
    ATTR_KEYS.forEach(function (k) { raw[k] = BODY_FX[k][0] + bodyDelta(T, k) + (role[k] || 0); });
    var order = ATTR_KEYS.slice().sort(function (x, y) { return raw[y] - raw[x]; }), wt = {};
    order.forEach(function (k, r) { wt[k] = r < CEIL_N ? 1 : r < CEIL_N + 2 ? 0.5 : 0; });
    var top = function (d) { return mean(order.slice(0, CEIL_N).map(function (k) { return Math.min(99, kneeVal(raw[k] + d)); })); };
    var s0 = top(0), want = s0 < CEIL_TARGET ? s0 + (CEIL_TARGET - s0) * CEIL_UP : s0 - (s0 - CEIL_TARGET) * CEIL_DOWN, lo = -15, hi = 20;
    for (var it = 0; it < 24; it++) { var mid = (lo + hi) / 2; if (top(mid) < want) lo = mid; else hi = mid; }
    var d = (lo + hi) / 2, o = {};
    ATTR_KEYS.forEach(function (k) { o[k] = kneeCap(raw[k] + d * wt[k]); });
    if (++capCacheN > 5000) { capCache = {}; capCacheN = 0; }
    capCache[key] = o;
    return o;
  }
  // Career ceiling for an attribute: body (height, weight, wingspan) AND position. CAP_MIN..99.
  function capFor(look, key, pos) {
    if (!BODY_FX[key]) return 99;
    return bodyCaps(look, pos && POSITIONS.indexOf(pos) >= 0 ? pos : null)[key];
  }
  // What the body does to each rating (UI +/- hints): this body's cap minus the cap of a neutral 6'6" frame of typical
  // weight and a +4 wingspan at the same position (so only the body shows, never the position).
  function bodyEffects(look, pos) {
    pos = normPos(pos);
    var nb = { heightIn: 78, weightLb: expWeight(78), wingspanIn: 78 + APE_DEF }, o = {};
    ATTR_KEYS.forEach(function (k) { o[k] = capFor(look, k, pos) - capFor(nb, k, pos); });
    return o;
  }
  function posOf(p) { return (p && (p.position || p.pos)) || 'SF'; }
  function attrCap(player, key) {
    if (!player) return 99;
    if (player.cmCaps && player.cmCaps[key] != null) return player.cmCaps[key];
    // v16: a built player grows up to his build, never past it
    if (player.build && typeof player.build === 'object' && player.build[key] != null) return clamp(Math.round(+player.build[key]), ATTR_MIN, 99);
    var c0 = capWithOrigin(player.look, key, posOf(player), player.origin), m2 = player.origin2 ? originCapMod(player.origin2, key) : 0;   // v20: a second origin (The Miss) counts too
    return m2 ? clamp(c0 + m2, CAP_MIN, 99) : c0;
  }

  // ------------------------------------------------------------------ contract v8: origins + intangibles
  // Every player has an origin (origins.js) and three intangibles on a 25-99 scale (league average 50): Composure
  // (clutch time + playoffs), Hustle (loose balls, offensive boards) and Compassion (love of the game: pushes through
  // fatigue and nerves, but brings tunnel vision in big moments). They sit outside the 1,040 attribute total.
  var nodeOrigins = null;
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeOrigins = require('./origins.js'); } catch (e) { nodeOrigins = null; }
  function OriginMod() { return (typeof window !== 'undefined' && window.HR && window.HR.Origins) || nodeOrigins; }
  var TRAIT_KEYS = ['composure', 'hustle', 'compassion'], TRAIT_MIN = 25, TRAIT_MAX = 99, ORIGIN_MODEL = 1;
  function originCapMod(origin, key) { var O = OriginMod(); return O && origin ? O.capMod(origin, key) : 0; }
  // career ceiling with the origin's +/- (a body-maxed 99 stays 99; a minus can bite into any ceiling)
  function capWithOrigin(look, key, pos, origin) {
    var c = capFor(look, key, pos), m = originCapMod(origin, key);
    return m ? clamp(c + m, CAP_MIN, 99) : c;
  }
  // v107 (Shine: "build and iq and athleticism ... its time for those to actually be things"): tools.js says what the three
  // are and what they do; this file only asks it.
  var nodeTools = null;
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeTools = require('./tools.js'); } catch (e) { nodeTools = null; }
  function ToolsMod() { return (typeof window !== 'undefined' && window.HR && window.HR.Tools) || nodeTools; }
  function setTools(p) { return ToolsMod().set(p, ovrFor); }
  // ------------------------------------------------------------------ v138: Intangibles (impact.js), the rating the games give
  // p.itg is the rating (25-99, 70 = exactly what his other ratings promise), p.ib what it adds to his overall, p.eye what
  // his results are worth to a coach or a GM (OVR points), p.im the season it is read from. So there are three numbers:
  //   p.ovr        what everybody sees: the 13 ratings and his Intangibles
  //   skill(p)     the 13 ratings alone: how good a team is on the floor, how he grows and declines
  //   eyeOvr(p)    what a coach or a GM goes by: the ratings and his results, the stat sheet counting more than in p.ovr
  var nodeImpact = null;
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeImpact = require('./impact.js'); } catch (e) { nodeImpact = null; }
  function ImpactMod() { return (typeof window !== 'undefined' && window.HR && window.HR.Impact) || nodeImpact; }
  function skill(p) { return (p.ovr || 0) - (p.ib || 0); }
  function setOvr(p, sk) { p.ib = clamp(sk + ImpactMod().bonus(p.itg), 25, 99) - sk; p.ovr = sk + p.ib; if (!p.ib) delete p.ib; return p; }
  function eyeOvr(p) { return skill(p) + (p.eye || 0); }
  function mySkill(st) { var p = st.player; return hasBuild(p) ? buildOvr(p.attrs, p.build) : ovrFor(p.attrs, posOf(p)); }
  function myEye(st) { return mySkill(st) + (st.player.eye || 0); }
  function offenseOf(a) { var j = jobsOf(a), hi = Math.max(j[0], j[1]), lo = Math.min(j[0], j[1]); return hi * 0.5 + lo * 0.2 + j[2] * 0.3; }
  // what the league gets out of its ratings, worked out once a night and kept in the save
  function impactFit(st) {
    var I = ImpactMod(), n = 0, L = st.league; L.teams.forEach(function (t) { n += t.w + t.l; });
    var key = st.season + ':' + Math.floor(n / L.teams.length);
    if (L.imf && L.imf.k === key) return L.imf.f;
    var list = []; L.teams.forEach(function (t) { t.roster.forEach(function (p) { if (p.im && p.im[0] === st.season) list.push({ p: p, skill: skill(p), off: offenseOf(p.attrs), pos: p.pos }); }); });
    if (!st.commish && st.player.im) list.push({ p: st.player, skill: mySkill(st), off: offenseOf(st.player.attrs), pos: posOf(st.player) });
    L.imf = { k: key, f: I.fit(list, st.season) };
    var F = FOMod(); if (F && F._ctxBump) F._ctxBump();   // a new night: the front offices look at everybody again
    return L.imf.f;
  }
  function impactRead(st, p) { var me = p === st.player; return ImpactMod().read(p, st.season, impactFit(st), me ? mySkill(st) : skill(p), offenseOf(p.attrs), posOf(p)); }
  function impactSet(st, p) {
    var me = p === st.player, sk = me ? mySkill(st) : skill(p), r = impactRead(st, p);
    p.itg = r.itg; p.eye = r.eye;
    if (me) p.ib = ImpactMod().bonus(p.itg); else setOvr(p, sk);
  }
  // a finished game goes into the season of everybody who played in it
  function impactGame(st, t, lines, win, po) {
    var tot = 0; lines.forEach(function (L) { tot += L.min; }); if (!tot) return;
    var k = clamp(240 / tot, 0.5, 8);
    lines.forEach(function (L) {
      var p = L.pl.isMe ? st.player : L.pl; if (!(L.min > 0)) return;
      ImpactMod().log(p, st.season, { line: L, k: k, pm: L.pm || 0, win: win, po: po, less: L.freed || 0 }); impactSet(st, p);
    });
  }
  // the rating with everything behind it, for the player card
  function intangibles(st, id) {
    var p = id === 'me' || (id && id.isMe) ? st.player : findPlayer(st, id && id.id ? id.id : id); if (!p || !p.attrs || p.hof) return null;
    if (p === st.player && st.commish) return null;
    var I = ImpactMod(), r = impactRead(st, p), sk = p === st.player ? mySkill(st) : skill(p), v = p.itg == null ? I.PAR : p.itg;
    return { v: v, bonus: p.ib || 0, skill: sk, ovr: clamp(sk + (p.ib || 0), 25, 99), word: I.grade(v), rows: I.rows(r), early: r.ev > 0 && r.ev < 0.4, played: r.ev > 0 };
  }
  // saves from before v138: the season so far (or the one that just ended) stands in for the games nobody took notes on
  var IMPACT_MODEL = 1;
  function upgradeImpactModel(st) {
    var I = ImpactMod(), any = 0, all = [];
    var back = function (p, t) {
      var r = zline(), g = 0; (p.cx || []).concat(p.sx ? [p.sx] : []).forEach(function (x) { if (x && x.s === st.season && x.r && !x.g && x.r[0] && x.r[SI.min]) { addLine(r, x.r); g += x.r[0]; } });
      var n = t.w + t.l; if (!g || !n) return;
      var last = (p === st.player ? (st.gameLog || []).filter(function (x) { return x.s === st.season && !x.po && x.line && x.line[0]; }).slice(-5).map(function (x) { return x.line; })
        : (p.gl || []).filter(function (x) { return x[0] === st.season && !x[1]; }).map(function (x) { return x.slice(7); })).map(function (l) { return I.impact(totOf(l)); });
      var m = last.reduce(function (s, v) { return s + v; }, 0) / Math.max(1, last.length), sd = last.length < 4 ? null : Math.sqrt(last.reduce(function (s, v) { return s + (v - m) * (v - m); }, 0) / (last.length - 1));
      I.backfill(p, st.season, { g: g, a: avgOf(r), pct: t.w / n, sd: sd }); all.push(p); any++;
    };
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { back(p, t); }); });
    if (!st.commish) back(st.player, myTeam(st));
    delete st.league.imf;
    all.forEach(function (p) { impactSet(st, p); });
    if (any) { st.league.teams.forEach(refreshTeam); addNews(st, 'INTANGIBLES: a new rating from what a player does for his team. Stats, wins, plus-minus and consistency now move everybody\'s overall'); }
    st.impactModel = IMPACT_MODEL;
  }
  // v115: looks.js decides how everybody looks and what the years do to it (no dice from this league's stream)
  var nodeLooks = null;
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeLooks = require('./looks.js'); } catch (e) { nodeLooks = null; }
  function LooksMod() { return (typeof window !== 'undefined' && window.HR && window.HR.Looks) || nodeLooks; }
  function myTools(p) {   // yours: Athleticism follows the player you built and your age, IQ is kept and grows every summer
    var v = { isMe: true, pos: p.position, attrs: p.attrs, build: hasBuild(p) ? p.build : null, look: p.look, age: p.age, declAt: p.declAt, traits: p.traits, ovr: ovrFor(p.attrs, p.position) };
    if (p.iq == null) p.iq = ToolsMod().iq0(v, ovrFor);
    v.ath = ToolsMod().ath0(v, ovrFor); v.iq = p.iq; return v;
  }
  function toolsView(st, p) { return ToolsMod().rows(p && p.isMe && st ? myTools(st.player) : p); }
  function everyTool(st) {   // saves from before v107, and anybody made since who has none yet
    st.league.teams.forEach(function (t) { t.roster.forEach(setTools); });
    if (st.fo) (st.fo.pool || []).concat(st.fo.adds || []).forEach(function (p) { if (p) setTools(p); });
  }
  function trait(pl, k) { var t = pl && pl.traits; return t && t[k] != null ? +t[k] : 50; }
  function makeTraits(origin, base) {
    var O = OriginMod(), o = {};
    TRAIT_KEYS.forEach(function (k) { o[k] = clamp(Math.round((base ? base[k] : 50) + (O ? O.traitMod(origin, k) : 0)), TRAIT_MIN, TRAIT_MAX); });
    return o;
  }
  // league players: a little personality noise, veterans are calmer, rebounders/defenders scrap more, old legs slow down
  function leagueTraitBase(st, p) {
    var a = p.attrs || {}, age = p.age || 26;
    return {
      composure: 50 + gauss(st) * 7 + clamp((age - 26) * 1.1, -6, 7) + (p.superstar ? 4 : 0),
      hustle: 50 + gauss(st) * 7 + clamp(((a.reb || 60) - 62) * 0.12 + ((a.perD || 60) - 62) * 0.06, -4, 5) - Math.max(0, age - 31) * 1.5,
      compassion: 50 + gauss(st) * 8
    };
  }
  function giveOrigin(st, p) {
    var O = OriginMod();
    p.origin = O ? O.roll(function () { return rnd(st); }) : 'normal';
    p.traits = makeTraits(p.origin, leagueTraitBase(st, p));
  }
  // yearly change: composure grows with experience, hustle and compassion fade late in a career (compassion also moves with the career: heart, below)
  function ageTraits(st, p, age, deepRun) {
    var t = p.traits || (p.traits = makeTraits(p.origin || 'normal'));
    t.composure = clamp(t.composure + (age <= 30 ? ri(st, 1, 2) : chance(st, 0.4) ? 1 : 0) + (deepRun ? 1 : 0), TRAIT_MIN, TRAIT_MAX);
    if (age > 30) t.hustle = clamp(t.hustle - (age > 33 ? 2 : 1), TRAIT_MIN, TRAIT_MAX);
    if (age > 33) t.compassion = clamp(t.compassion - 1, TRAIT_MIN, TRAIT_MAX);
  }
  // ------------------------------------------------------------------ v75 (Shine): the love of the game, and when the legs go
  // Compassion moves with the career. The season's honours feed it (All-Star and All-League a little, a title more, a Finals
  // MVP or an MVP the most) and losing wears it down (a missed playoffs, and again for a bad team). Steps shrink toward
  // either end of the scale, so a career adds up without running away. The same rules for every player, you included.
  var HEART = { as: 1, alg: 1, ring: 3, fmvp: 4, mvp: 4, miss: -1, bad: -1 }, BAD_TEAM = 0.35;
  function heart(st, p, d) {
    if (!p || !d) return;
    var t = p.traits || (p.traits = makeTraits(p.origin || 'normal')), c = +t.compassion || 50;
    var m = Math.abs(d) * (d > 0 ? clamp((TRAIT_MAX - c) / (TRAIT_MAX - 50), 0, 1.2) : clamp((c - TRAIT_MIN) / (50 - TRAIT_MIN), 0, 1.2));
    t.compassion = clamp(Math.round(c) + (d > 0 ? 1 : -1) * chanceRound(st, m), TRAIT_MIN, TRAIT_MAX);
  }
  // The decline starts at an age from 32 to 36, each later age rarer than the one before (31 / 24 / 19 / 15 / 11% at a
  // Compassion of 50; across a simulated league about 39 / 25 / 15 / 11 / 10%). Compassion and the origin's longevity lean
  // the odds: the ones who still love it, on a body that has held up, get more years (at 70 it is 7 / 11 / 17 / 26 / 39%,
  // at 35 it is 54 / 26 / 12 / 6 / 3%). Rolled once per birthday; the age it started is kept (p.declAt), the last prime age
  // in p.primeAt.
  var DECL_FROM = 32, DECL_TO = 36, DECL_STEP = 0.78, DECL_HEART = 30, PRIME_UP = 0.12;
  function driveOf(p) {
    var O = OriginMod(), lg = O && O.longevity ? O.longevity(p.origin) + O.longevity(p.origin2) : 0;
    return trait(p, 'compassion') + lg;
  }
  // the chance that the decline starts at this age, for a player still in his prime
  function declineOdds(p, age) {
    if (age < DECL_FROM) return 0;
    if (age >= DECL_TO) return 1;
    var r = DECL_STEP * Math.exp((driveOf(p) - 50) / DECL_HEART), sum = 0;
    for (var k = 0; k <= DECL_TO - age; k++) sum += Math.pow(r, k);
    return 1 / sum;
  }
  // v88 (Shine: "I can't see players' regression age or change it in commissioner"): in a commissioner league the roll for
  // each birthday is settled by the league and the player instead of the dice that night, so the age he will start to decline
  // can be read ahead of time (declineAge). The odds are the same ones, and p.declSet is an age the commissioner chose.
  function declineRoll(st, p, age) {
    if (!cmOn(st)) return chance(st, declineOdds(p, age));
    var x = strHash((st.commish.fate || 1) + ':' + p.id + ':' + age), t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 < declineOdds(p, age);
  }
  // commissioner only: { at: the age his decline starts, on: it already has, set: the commissioner chose it, auto: what it is without him }
  function declineAge(st, p) {
    if (!cmOn(st) || !p || !p.age) return null;
    var a = p.declAt;
    if (!a) for (a = Math.max(DECL_FROM, (p.primeAt || 0) + 1); a < DECL_TO && !declineRoll(st, p, a);) a++;
    var at = p.declSet || a; return { at: at, on: p.age >= at, set: !!p.declSet, auto: a };
  }
  // true once the decline has begun. Birthdays nobody rolled (an older save, a veteran generated mid-career) are caught up.
  function declining(st, p, age) {
    if (p.declSet) return age >= p.declSet;
    if (p.declAt) return true;
    for (var a = Math.max(DECL_FROM, (p.primeAt || 0) + 1); a <= age; a++) {
      if (declineRoll(st, p, a)) { p.declAt = a; delete p.primeAt; return true; }
    }
    if (age >= DECL_FROM) p.primeAt = age;
    return false;
  }
  // v88 (Shine: "97 ovr, regression in 7 years, simmed 5 and he was a 94?"): nobody loses a point before his decline starts.
  // A finished player holds what he has and now and then finds one more; until v88 he also slipped by one as often as not
  function primeStep(st, ob) { return chance(st, ob >= 85 ? PRIME_UP / 3 : PRIME_UP) ? 1 : 0; }   // rarer near the top, so the elite stays small
  // a veteran's summer (30 and older): the prime holds (nobody gets better at 33) until the decline starts, and then it
  // goes quickly
  function vetStep(st, p) {
    if (!declining(st, p, p.age)) return 0;
    var s = ToolsMod().savvy(p), d = p.age === (p.declSet || p.declAt) ? ri(st, -4, -1) : ri(st, -5, -2);
    return Math.min(-1, d + (s < 0 ? -1 : 1) * chanceRound(st, Math.abs(s)));   // v107: a smart veteran loses less of his game
  }
  // scouting grade for a 25-99 intangible
  function traitGrade(v) { return v >= 85 ? 'A+' : v >= 77 ? 'A' : v >= 70 ? 'B+' : v >= 62 ? 'B' : v >= 55 ? 'C+' : v >= 46 ? 'C' : v >= 38 ? 'D' : 'F'; }
  // composure under pressure: compassion pushes a nervous player part of the way back up
  function clutchMind(pl) { var c = trait(pl, 'composure'), h = trait(pl, 'compassion'); return c + Math.max(0, h - c) * 0.35; }
  // tunnel vision (0..1) for a high-compassion player in a big moment
  function tunnel(pl) { return clamp((trait(pl, 'compassion') - 60) / 35, 0, 1); }
  // v101 (Shine: "we changed how the ratings are like the ovr, revert it"). v76 stretched the top of the OVR scale (past
  // 84.5 every point read as 1.5, so a 93 showed as 97) and that is gone again: OVR is the formula's own number. A save
  // written while the stretch was on (ovrModel 2) still holds the stretched numbers, so they are put back once: every
  // OVR is read again from the ratings, and the few kept as a bare number are converted. Nobody's ratings change.
  // v109: ovrModel 4 is the six-job OVR with well-rounded stars. A save from before keeps its people and their overalls: every
  // generated player is rounded out to the OVR he already had (reshape), college players too (college.js). A player somebody
  // made in the Commissioner's editor is left exactly as he is, and only his OVR is read again. On a generated player, a
  // rating well past what his body allows was put there on purpose (the editor, a high-flyer's dunk): that one stays put.
  var OVR_MODEL = 4;
  function handMade(p) {
    return !!(p._cm || p.cmCaps || totalAttrs(p.attrs) > SHAPE_MAX);
  }
  function reshape(p) {
    if (!p || !p.attrs || !p.pos) return p;
    var key = p.id + ':' + p.seed;
    if (!handMade(p)) {
      p.attrs = roundOut(p.attrs, p.pos, p.look, p.origin, p.ovr || shapeOvr(p.attrs, p.pos), key, 4);
      if (p.peak) p.peak = roundOut(p.peak, p.pos, p.look, p.origin, p.potB || p.pot || shapeOvr(p.peak, p.pos), key);
    }
    p.ovr = ovrFor(p.attrs, p.pos);
    if (p.pot && p.pot < p.ovr) p.pot = p.ovr;
    return p;
  }
  function upgradeOvrModel(st) {
    if (st.ovrModel === 2) {
      var L = st.league, F = st.fo || {}, dn = function (v) { return typeof v !== 'number' ? v : clamp(Math.round(v <= 84.5 ? v : 84.5 + (v - 84.5) / 1.5), 25, 99); };
      var fix = function (p) {
        if (!p) return;
        if (p.attrs && p.pos) p.ovr = shapeOvr(p.attrs, p.pos); else if (p.ovr != null) p.ovr = dn(p.ovr);
        if (p.pot) p.pot = Math.max(p.ovr || 0, dn(p.pot));
      };
      if (L && L.teams) L.teams.forEach(function (t) { (t.roster || []).forEach(fix); });
      (F.pool || []).forEach(fix); (F.adds || []).forEach(fix);
      ((L && L.ret) || []).forEach(function (r) { r.ovr = dn(r.ovr); });
      ((F.lastDraft && F.lastDraft.picks) || []).forEach(function (x) { x.ovr = dn(x.ovr); x.pot = dn(x.pot); });
    }
    if (!(st.ovrModel >= 4)) {
      var F4 = st.fo || {};
      st.league.teams.forEach(function (t) { (t.roster || []).forEach(reshape); refreshTeam(t); });
      (F4.pool || []).forEach(reshape); (F4.adds || []).forEach(reshape);
    }
    st.ovrModel = OVR_MODEL;
  }
  // an origin change can lower a ceiling: pull any rating that now sits above it back down
  function clampToCaps(p) { ATTR_KEYS.forEach(function (k) { var c = attrCap(p, k); if (p.attrs[k] > c) p.attrs[k] = c; }); }
  // v20 (Shine): what the draft-night flashback left you with. F = { traits: { composure: +5 }, origin2: 'themiss', ending }.
  // The changes go into the same three intangibles every origin uses. A second origin is one of the league's own origins
  // (origins.js), held next to the career origin: its intangibles and fame are added, and its ceilings come off the build.
  function applyFlash(p, F) {
    var O = OriginMod(), tr = F.traits && typeof F.traits === 'object' ? F.traits : {}, got = {}, o2 = F.origin2;
    TRAIT_KEYS.forEach(function (k) {
      var d = clamp(Math.round(+tr[k] || 0), -20, 20); if (!d) return;
      p.traits[k] = clamp(trait(p, k) + d, TRAIT_MIN, TRAIT_MAX); got[k] = d;
    });
    if (o2 && O && O.BY_ID[o2] && !O.BY_ID[o2].career && o2 !== p.origin && !p.origin2) {
      p.origin2 = o2;
      TRAIT_KEYS.forEach(function (k) { p.traits[k] = clamp(trait(p, k) + O.traitMod(o2, k), TRAIT_MIN, TRAIT_MAX); });
      if (hasBuild(p)) ATTR_KEYS.forEach(function (k) { var m = O.capMod(o2, k); if (m) p.build[k] = clamp(Math.round(+p.build[k]) + m, ATTR_MIN, 99); });
      p.fame = clamp(p.fame + (O.get(o2).fame || 0), 0, 100);
    }
    p.flash = { ending: F.ending ? String(F.ending).slice(0, 12) : null, traits: got, origin2: p.origin2 || null };
  }
  function upgradeOriginModel(st) {
    st.league.teams.forEach(function (t) { (t.roster || []).forEach(function (r) { if (!r.origin || !r.traits) giveOrigin(st, r); }); });
    var p = st.player;
    if (!p.origin || !p.traits) {
      p.origin = 'normal'; p.traits = makeTraits('normal');
      p.originPick = true;   // older career: one free origin choice from the Player tab
      addNews(st, 'ORIGINS: every player now has an origin and three intangibles. Pick yours on the Player tab!');
    }
    st.originModel = ORIGIN_MODEL;
  }
  // YOU: choose an origin once (old saves). Traits keep any growth earned so far; fame gets the origin's bonus.
  // v26: your own tendencies, for when the game plays for you. ov: { key: 0..100 } (null clears them all: back to your game)
  function setMyTend(st, ov) {
    var T = TendMod(), p = st && st.player; if (!p) return false;
    if (!ov) { delete p.tendOv; save(st); return true; }
    var out = {}, n = 0;
    Object.keys(ov).forEach(function (k) { if (T && !T.BY_ID[k]) return; var v = +ov[k]; if (!isFinite(v)) return; out[k] = Math.round(clamp(v, 0, 100)); n++; });
    if (n) p.tendOv = out; else delete p.tendOv;
    save(st); return true;
  }
  function setMyOrigin(st, id) {
    var O = OriginMod(), p = st.player;
    if (!O || !O.BY_ID[id]) return { ok: false, reason: 'Unknown origin' };
    if (!p.originPick) return { ok: false, reason: 'Your origin is already set' };
    var old = p.origin || 'normal';
    TRAIT_KEYS.forEach(function (k) { p.traits[k] = clamp(trait(p, k) - O.traitMod(old, k) + O.traitMod(id, k), TRAIT_MIN, TRAIT_MAX); });
    p.fame = clamp(p.fame + O.get(id).fame - O.get(old).fame, 0, 100);
    p.origin = id; delete p.originPick;
    clampToCaps(p);
    refreshArchetype(st, true);
    addNews(st, 'ORIGIN: ' + p.name + ' is ' + O.get(id).name + ' (' + O.rarity(id).label + ')');
    save(st);
    return { ok: true, origin: id, traits: copy(p.traits) };
  }
  function originView(id) {
    var O = OriginMod(); if (!O) return null;
    var o = O.get(id), r = O.rarity(id);
    return { id: o.id, name: o.name, rarity: r.id, rarityLabel: r.label, color: r.color, desc: o.desc, neg: !!o.neg,
      chance: O.chanceOf(o.id), effects: O.effects(o.id, ATTR_LABELS) };
  }

  // Attribute budget: nobody can be great at everything. (v109: 1,100, it was 1,040. The old number was so tight that a star
  // could only be paid for by emptying two or three other skills.) SHAPE_MAX: the old one, still what the first draft of a
  // generated player is fitted to, before roundOut
  var TOTAL_MAX = 1100, SHAPE_MAX = 1040;
  function totalAttrs(attrs) {
    var s = 0;
    if (attrs) for (var i = 0; i < ATTR_KEYS.length; i++) s += Math.round(+attrs[ATTR_KEYS[i]] || 0);
    return s;
  }
  // Scale ratings down proportionally above a floor until the sum fits TOTAL_MAX (old saves, generation, development).
  // floor: number or function(key). Returns true when something changed.
  function fitBudget(attrs, floor, max) {
    max = max || TOTAL_MAX;
    var tot = totalAttrs(attrs);
    if (tot <= max) return false;
    var fl = {}, fsum = 0;
    ATTR_KEYS.forEach(function (k) { fl[k] = Math.min(attrs[k], typeof floor === 'function' ? floor(k) : (floor == null ? ATTR_MIN : floor)); fsum += fl[k]; });
    var f = clamp((max - fsum) / Math.max(1, tot - fsum), 0, 1);
    ATTR_KEYS.forEach(function (k) { attrs[k] = Math.floor(fl[k] + (attrs[k] - fl[k]) * f); });
    // floor() can leave a few points on the table: hand them back to the best skills
    var order = ATTR_KEYS.slice().sort(function (x, y) { return attrs[y] - attrs[x]; }), i = 0;
    for (tot = totalAttrs(attrs); tot < max && i < 13; i++) {
      var k = order[i];
      if (attrs[k] < 99) { attrs[k]++; tot++; }
    }
    return true;
  }

  // v109 OVR (Shine: "the super stars in this game are all specialists ... a player that helps win games is a well rounded
  // player"). Basketball is six jobs, and OVR is how well a man does them:
  //    finishing (his best of layup, dunk and inside), shooting (mid, three, free throw), playmaking (pass, dribble),
  //    perimeter defence (perimeter D, steal), interior defence (interior D, block), rebounding.
  //  1. JOB_FIT: a job counts a little less where the position is not asked to do it (a point guard's rim protection).
  //  2. The jobs are ranked, best first, and averaged with JOB_W: what he is best at counts most, and every job counts.
  //  3. OVR_A + OVR_B * that, and a little steeper past OVR_K, where the stars are.
  //  Before, the 13 ratings themselves were ranked, so a great shooter was paid three times for one job (mid, three, free
  //  throw) and a job nobody did cost next to nothing: emptying three skills to max five others was always right.
  //  Monotone: raising any rating never lowers OVR. Range 25..99.
  var JOB_W = [0.27, 0.22, 0.17, 0.14, 0.11, 0.09], OVR_A = -14.2, OVR_B = 1.29, OVR_K = 78.4, OVR_UP = 1.17;
  var JOB_FIT = { PG: [0.96, 1, 1, 0.96, 0.88, 0.91], SG: [1, 1, 0.99, 1, 0.89, 0.93], SF: [1, 1, 1, 1, 0.93, 0.96], PF: [1, 0.9, 0.95, 0.94, 0.98, 0.97], C: [1, 0.86, 0.93, 0.86, 0.97, 1] };
  function jobsOf(a) {
    var v = function (k) { return +a[k] || 0; }, f = [v('layup'), v('dunk'), v('inside')].sort(function (x, y) { return y - x; });
    return [f[0] * 0.55 + f[1] * 0.3 + f[2] * 0.15, Math.max(v('mid'), v('three')) * 0.55 + Math.min(v('mid'), v('three')) * 0.25 + v('ft') * 0.2,
      v('pass') * 0.55 + v('dribble') * 0.45, v('perD') * 0.7 + v('steal') * 0.3, v('intD') * 0.6 + v('block') * 0.4, v('reb')];
  }
  function ovrExact(attrs, pos) {
    var fit = JOB_FIT[pos] || JOB_FIT.SF, u = jobsOf(attrs).map(function (v, i) { return 25 + (v - 25) * fit[i]; }).sort(function (x, y) { return y - x; }), s = 0;
    for (var i = 0; i < 6; i++) s += u[i] * JOB_W[i];
    s = OVR_A + OVR_B * s;
    return s <= OVR_K ? s : OVR_K + (s - OVR_K) * OVR_UP;
  }
  function ovrFor(attrs, pos) {
    if (!attrs) return 1;
    return clamp(Math.round(ovrExact(attrs, pos)), 25, 99);
  }

  // The number OVR was before v109 (contract v4): the 13 ratings, best first, with rank weights, after a position fit. Two
  // things still run on it: the meter of the player you build yourself (buildOvr, his finished build is his 99 whatever
  // its shape), and the first draft of a generated player (shapeOvr), which roundOut then turns into the real one.
  var OVR_RANK_W = [2.2, 2.0, 1.8, 1.6, 1.4, 1.2, 1.0, 0.8, 0.6, 0.5, 0.4, 0.3, 0.3];
  var OVR_STRETCH = 0.25;
  var POS_FIT = {};
  POSITIONS.forEach(function (p) { POS_FIT[p] = POS_W[p].map(function (w) { return Math.min(1, 0.7 + 0.3 * w / 0.9); }); });
  // the formula before rounding. pos === null: no position fit (every rating counts in full), used for built players
  function ovrRaw(attrs, pos) {
    var fit = pos === null ? null : (POS_FIT[pos] || POS_FIT.SF), u = [];
    for (var i = 0; i < ATTR_KEYS.length; i++) u.push(25 + ((+attrs[ATTR_KEYS[i]] || 0) - 25) * (fit ? fit[i] : 1));
    u.sort(function (a, b) { return b - a; });
    var s = 0, t = 0;
    for (i = 0; i < u.length; i++) { s += u[i] * OVR_RANK_W[i]; t += OVR_RANK_W[i]; }
    var core = s / t;
    return core <= 60 ? core : core + (core - 60) * OVR_STRETCH;
  }
  function shapeOvr(attrs, pos) { return clamp(Math.round(ovrRaw(attrs, pos)), 25, 99); }
  // v16: a player with a build (yours) reads 99 when the build is finished; everyone else uses the league formula
  function hasBuild(p) { return !!(p && p.build && typeof p.build === 'object' && p.build[ATTR_KEYS[0]] != null); }
  function ovr(p) {
    if (!p || !p.attrs) return 1;
    var b = p.ib || 0;   // v138: what your Intangibles add or take
    return clamp((hasBuild(p) ? buildOvr(p.attrs, p.build) : ovrFor(p.attrs, posOf(p))) + b, 25, 99);
  }
  // ---- v16 (Shine): the 2K-style player builder.
  //   Physical measurements determine your potential. Attribute investment determines your player.
  //   Progression determines how close you get to that potential.
  // 1. BUILD CAPS come from the body only (height, weight, wingspan through the v5 body model, never the position):
  //    buildCap = the body's scouting cap, lifted so that a suited frame reaches 99 and an unsuited one stays limited
  //    (5'8" Block ~58, 7'4" Three ~80, 7'0" with a 7'10" wingspan Block 99). The body never GIVES a rating: every
  //    rating starts at BUILD_MIN and only moves when the player puts points into it.
  // 2. THE BUILD is the player at 99 OVR. It is bought with BUILD_BUDGET (850) attribute points. A point costs 1
  //    while the rating is still Developing, 4 once it is Established (72+) and 6 once it is Elite (88+) (v16.1,
  //    Shine), so one rating from 25 to 99 costs 182: the budget buys four 99s and little else, or a wider game.
  //    Nobody can max every cap: that costs between about 1,400 and 2,000 points depending on the body.
  // 3. THE ROOKIE is the same build scaled down toward the floor (every rating keeps its share of the build) until
  //    he reads 60 OVR (70 for The Chosen One). His ratings then grow back up to the build, never past it.
  // 4. OVR of a built player (buildOvr): the league's own formula on his real ratings, without the position fit,
  //    plus a bonus that grows with his progress so that the finished build reads exactly 99. League players are untouched.
  // player.build = the finished build ({ key: rating }); a player without one (older saves) keeps the v5 rules.
  var CREATE_POOL = 130;   // v5 creation pool: only kept for saves and callers from before v16
  var CREATE_CAP_MIN = 30, CREATE_CAP_MAX = 78, BASE_MIN = 28, BASE_MAX = 52;
  var TIER2 = 72, TIER3 = 88;   // archetype tiers: Established / Elite (also where a build point gets dearer)
  var BUILD_MODEL = 1, BUILD_BUDGET = 850, BUILD_MIN = ATTR_MIN, BUILD_LIFT = 0.75, BUILD_LIFT_ADD = 2, COST_EST = 4, COST_ELITE = 6;
  var COST_TO = (function () { var t = [], s = 0; for (var x = 0; x <= 99; x++) { if (x > BUILD_MIN) s += pointCost(x); t.push(s); } return t; })();
  // what the point that takes a rating TO x costs
  function pointCost(x) { return x >= TIER3 ? COST_ELITE : x >= TIER2 ? COST_EST : 1; }
  function costOf(v) { return COST_TO[clamp(Math.round(+v || 0), BUILD_MIN, 99)]; }
  function buildCost(attrs) { var s = 0; if (attrs) ATTR_KEYS.forEach(function (k) { s += costOf(attrs[k]); }); return s; }
  // v12 (Shine) draft night: your career origin sets the OVR you enter the league at (60, The Chosen One 70), plus
  // age, fame, fans and where you go in the draft. Any other origin id = Normal. (pool / capAdd: pre-v16, unused.)
  var CAREER_ORIGINS = {
    normal: { id: 'normal', pool: 215, ovrCap: 60, capAdd: 0, age: 19, fame: 5, fans: 25000, value: 0, from: 'college' },
    c_liga: { id: 'c_liga', pool: 215, ovrCap: 60, capAdd: 0, age: 20, fame: 0, fans: 2500, value: -1.0, from: 'liga' },
    c_chosen: { id: 'c_chosen', pool: 360, ovrCap: 70, capAdd: 9, age: 18, fame: 40, fans: 1000000, value: 99, from: 'hs', spotlight: true }
  };
  function careerOrigin(id) { return CAREER_ORIGINS[id] || CAREER_ORIGINS.normal; }
  // pool = attribute points for the build, ovrCap = what a finished build reads, startOvr = the OVR you are drafted at
  function createRules(origin) {
    var c = careerOrigin(origin);
    return { pool: BUILD_BUDGET, ovrCap: 99, startOvr: c.ovrCap, min: BUILD_MIN, age: c.age, fame: c.fame, fans: c.fans };
  }
  // the v5 starting floor (28-52 from the body's cap): only used to repair saves from before the attribute budget
  function baseFromCap(c) { var x = clamp((c - CAP_MIN) / (99 - CAP_MIN), 0, 1); return clamp(Math.round(BASE_MIN + (BASE_MAX - BASE_MIN) * x * x * x * x), BASE_MIN, BASE_MAX); }
  function legacyBase(position, look) {
    var pos = normPos(position), lk = lookWithBody(look, pos), a = {};
    ATTR_KEYS.forEach(function (k) { a[k] = baseFromCap(capFor(lk, k, pos)); });
    return a;
  }
  // The ceiling a body puts on one rating of a build. No position in it: two players with the same measurements have
  // the same caps whatever they call themselves.
  //   lifted = 99 - (99 - bodyCap) * 0.75 + 2     (body cap 96+ -> 99, 85 -> 91, 70 -> 79, 41 -> 58)
  //   Three Pointer also has a hard ceiling for towers: 6'9" 99, then -2.5 per inch (7'0" 91, 7'4" 81).
  var SHORT_EDGE = { dribble: [74, 1.0], steal: [70, 0.8], three: [73, 0.5], mid: [73, 0.5], pass: [73, 0.5] };   // [height in, cap lost per inch above]
  function buildCap(look, key, origin) {
    if (!BODY_FX[key]) return 99;
    var b = normLook(look, 'SF'), c = bodyCaps(look, null)[key];
    // v61.3 builder dunk (Shine: "a 6'2 slasher is literally Ja Morant", "obviously there should still be height rules,
    // a 5'8 guy shouldn't have a 95 dunk"): above the rim is bounce, so down to 6'2" a build keeps the dunk ceiling of a
    // 6'6" frame, plus a little guard bounce (a 6'2" high-flyer reaches 95 with a normal wingspan, 98 with the Football
    // origin). Below 6'2" it falls away fast: 6'0" about 90, 5'10" 85, 5'8" 79
    if (key === 'dunk' && b.h < 78) {
      var T0 = bodyTerms(look, 'SF'); c = kneeCap(BODY_FX.dunk[0] + bodyDelta(T0, 'dunk') + 3.0 * T0.short + 5 * Math.min(1, (78 - b.h) / 2) - 6 * Math.max(0, T0.short - 4));
    }
    var v = Math.round(99 - (99 - c) * BUILD_LIFT) + BUILD_LIFT_ADD;
    if (key === 'three' && b.h > 81) v = Math.min(v, Math.floor(99 - (b.h - 81) * 2.5));
    // v61.3 (Shine: "but they have boosts in other categories"): the small man's edge. Every height is a trade: a short
    // build gives up the rim and the glass, and is the one who can max the handle, the hands and the jumper. These
    // ceilings start falling at his height and keep falling an inch at a time for every taller frame
    var E = SHORT_EDGE[key];
    if (E) { var edge = Math.round(99 - Math.max(0, b.h - E[0]) * E[1]); v = b.h <= E[0] ? Math.max(v, edge) : Math.min(v, Math.max(edge, v - 3)); }
    var m = originCapMod(origin, key);
    return clamp(v + m, CAP_MIN, 99);
  }
  function buildCaps(look, origin) { var o = {}; ATTR_KEYS.forEach(function (k) { o[k] = buildCap(look, k, origin); }); return o; }
  // what this body does to each build cap, against a neutral 6'6" frame of typical weight and a +4 wingspan
  function buildEffects(look, origin) {
    var nb = { heightIn: 78, weightLb: expWeight(78), wingspanIn: 78 + APE_DEF }, o = {};
    ATTR_KEYS.forEach(function (k) { o[k] = buildCap(look, k, origin) - buildCap(nb, k, origin); });
    return o;
  }
  // every rating starts at the floor: the body gives nothing by itself
  function createBase() { var a = {}; ATTR_KEYS.forEach(function (k) { a[k] = BUILD_MIN; }); return a; }
  function createCap(position, look, key, origin) { return buildCap(lookWithBody(look, normPos(position)), key, origin); }
  function createCaps(pos, lk, origin) { return buildCaps(lookWithBody(lk, normPos(pos)), origin); }
  // OVR of a built player: L = the league formula on his real ratings (no position fit), plus the gap between his
  // finished build and 99, phased in with the cube of his progress:
  //   ovr = L + (99 - Lbuild) * ((L - 25) / (Lbuild - 25))^3
  // A rookie therefore reads what a league player with his ratings would (60 OVR is about a league 59), and the
  // number closes on 99 as he closes on his build. Never decreases when a rating goes up.
  function buildOvr(attrs, build) {
    if (!attrs || !build) return 1;
    var top = ovrRaw(build, null), cur = Math.min(top, ovrRaw(attrs, null));
    if (top <= 26) return 25;
    var t = clamp((cur - 25) / (top - 25), 0, 1);
    return clamp(Math.round(cur + (99 - top) * t * t * t - 1e-9), 25, 99);
  }
  // the builder's meter while points are still unspent: 25 with nothing spent, 99 when nothing more can be bought
  function buildFull(build, caps, left) {
    return !ATTR_KEYS.some(function (k) { return build[k] < caps[k] && build[k] < 99 && pointCost(build[k] + 1) <= left; });
  }
  function buildMeter(build, caps) {
    var used = buildCost(build), left = BUILD_BUDGET - used;
    if (caps && buildFull(build, caps, left)) return 99;
    return clamp(Math.round(25 + 74 * used / BUILD_BUDGET), 25, caps ? 98 : 99);
  }
  // The same build, less developed. Each rating's share of the way from the floor to 99, x = (build - 25) / 74, is
  // bent to x^1.5 and then scaled by one number g: rating = 25 + 74 * g * x^1.5. g is the smallest value that reads
  // `startOvr`. So nothing is subtracted flat: his best skills are the furthest along (a 99 enters around 68 at
  // 60 OVR, around 77 at 70 OVR), his secondary skills are raw and a hole stays a hole (a 50 enters around 33).
  var START_CURVE = 1.5;
  function buildStart(build, startOvr) {
    var target = clamp(Math.round(+startOvr || 60), 25, 99), b = {}, x = {};
    ATTR_KEYS.forEach(function (k) { b[k] = clamp(Math.round(+build[k] || BUILD_MIN), BUILD_MIN, 99); x[k] = Math.pow((b[k] - BUILD_MIN) / (99 - BUILD_MIN), START_CURVE); });
    var at = function (g) { var a = {}; ATTR_KEYS.forEach(function (k) { a[k] = Math.min(b[k], Math.round(BUILD_MIN + (99 - BUILD_MIN) * g * x[k])); }); return a; };
    if (buildOvr(b, b) <= target) return b;
    var lo = 0, hi = 2;
    for (var it = 0; it < 32; it++) { var mid = (lo + hi) / 2; if (buildOvr(at(mid), b) < target) lo = mid; else hi = mid; }
    return at(hi);
  }
  // spend what is left of the budget evenly: one point at a time into the lowest rating that can still take one
  function completeBuild(build, caps) {
    var left = BUILD_BUDGET - buildCost(build), n = 0;
    for (var guard = 0; guard < 2000 && left > 0; guard++) {
      var lo = null;
      ATTR_KEYS.forEach(function (k) { if (build[k] < caps[k] && build[k] < 99 && pointCost(build[k] + 1) <= left && (!lo || build[k] < build[lo])) lo = k; });
      if (!lo) break;
      build[lo]++; left -= pointCost(build[lo]); n++;
    }
    return n;
  }
  // Points left over when a build is locked in go into the player he already designed: every rating keeps its share
  // of the way up from the floor and all of them grow together (a 50 Block next to a 92 Three stays a 50-something
  // next to a 97), each stopping at its body cap. Only what still cannot be placed is spread evenly. Returns the
  // number of rating points added.
  function growBuild(build, caps) {
    var before = totalAttrs(build), b0 = copy(build);
    if (ATTR_KEYS.some(function (k) { return b0[k] > BUILD_MIN; })) {
      var at = function (g) { var a = {}; ATTR_KEYS.forEach(function (k) { a[k] = Math.max(b0[k], Math.min(caps[k], Math.round(BUILD_MIN + (b0[k] - BUILD_MIN) * g))); }); return a; };
      var lo = 1, hi = 4;
      for (var it = 0; it < 30; it++) { var mid = (lo + hi) / 2; if (buildCost(at(mid)) <= BUILD_BUDGET) lo = mid; else hi = mid; }
      var a = at(lo);
      ATTR_KEYS.forEach(function (k) { build[k] = a[k]; });
      // the last few points: one each into his best ratings that can still take one
      var left = BUILD_BUDGET - buildCost(build), order = ATTR_KEYS.filter(function (k) { return b0[k] > BUILD_MIN; }).sort(function (x, y) { return b0[y] - b0[x]; });
      for (var guard = 0, moved = true; guard < 50 && moved && left > 0; guard++) {
        moved = false;
        order.forEach(function (k) { if (build[k] < caps[k] && build[k] < 99 && pointCost(build[k] + 1) <= left) { build[k]++; left -= pointCost(build[k]); moved = true; } });
      }
    }
    completeBuild(build, caps);
    return totalAttrs(build) - before;
  }
  // Check (and repair) a user's BUILD (the 99 OVR player). Ratings are rounded and clamped to [BUILD_MIN, buildCap]; an
  // overspend is trimmed from the highest ratings; points left over grow the build as designed (growBuild; filled =
  // how many rating points that added). ok=false when anything had to be fixed or the input is unusable (valid=false).
  // attrs: the build. start: the rookie it enters the league as.
  function validateBuild(position, look, attrs, origin) {
    var pos = normPos(position), lk = lookWithBody(look, pos), caps = buildCaps(lk, origin), out = {}, errors = [];
    var valid = !!attrs && typeof attrs === 'object' && ATTR_KEYS.every(function (k) { return isFinite(+attrs[k]) && attrs[k] !== null && attrs[k] !== ''; });
    if (!valid) return { ok: false, valid: false, attrs: null, spent: 0, left: BUILD_BUDGET, errors: ['missing or invalid attributes'] };
    ATTR_KEYS.forEach(function (k) {
      var v = Math.round(+attrs[k]);
      if (v < BUILD_MIN) { errors.push(k + ' below the floor ' + BUILD_MIN); v = BUILD_MIN; }
      if (v > caps[k]) { errors.push(k + ' above its body cap ' + caps[k]); v = caps[k]; }
      out[k] = v;
    });
    var spent = buildCost(out);
    if (spent > BUILD_BUDGET) {
      errors.push('spent ' + spent + ' of ' + BUILD_BUDGET + ' points');
      for (var guard = 0; guard < 2000 && spent > BUILD_BUDGET; guard++) {
        var big = null;
        ATTR_KEYS.forEach(function (k) { if (out[k] > BUILD_MIN && (!big || out[k] > out[big])) big = k; });
        if (!big) break;
        spent -= pointCost(out[big]); out[big]--;
      }
    }
    var filled = growBuild(out, caps);
    spent = buildCost(out);
    return { ok: !errors.length, valid: true, attrs: out, start: buildStart(out, careerOrigin(origin).ovrCap), startOvr: careerOrigin(origin).ovrCap,
      spent: spent, left: BUILD_BUDGET - spent, filled: filled, errors: errors };
  }
  // A full build for a career started without one (tests, the throwaway exhibition league): what the position usually
  // asks for, inside this body's caps. The builder itself never suggests anything: it starts empty.
  // focus: optional family id whose skills get the points first.
  function autoBuild(position, look, focus, origin) {
    var pos = normPos(position), lk = lookWithBody(look, pos), caps = buildCaps(lk, origin), w = {}, F = ARCH_BY_ID[focus];
    ATTR_KEYS.forEach(function (k, i) { w[k] = clamp(POS_W[pos][i] / 1.2, 0.3, 1); });
    if (F && F.special !== 'swiss') for (var fk in F.keys) w[fk] = Math.max(w[fk], 0.85 + 0.25 * F.keys[fk]);
    var at = function (g) { var a = {}; ATTR_KEYS.forEach(function (k) { a[k] = clamp(Math.round(BUILD_MIN + (caps[k] - BUILD_MIN) * w[k] * g), BUILD_MIN, caps[k]); }); return a; };
    var lo = 0, hi = 3;
    for (var it = 0; it < 30; it++) { var mid = (lo + hi) / 2; if (buildCost(at(mid)) <= BUILD_BUDGET) lo = mid; else hi = mid; }
    var a = at(lo);
    completeBuild(a, caps);
    return a;
  }
  // Create-screen helper kept from v2: a position-typical finished build.
  function previewAttrs(position, look) { return autoBuild(position, look); }
  // archetype of a build in the builder: `next.capped` is judged against the build caps of this body
  function buildArch(build, look, pos, origin) {
    var a = archetypeOf(build, look, pos);
    if (a && a.next && a.next.needs) { var caps = buildCaps(lookWithBody(look, normPos(pos)), origin); a.next.capped = a.next.needs.some(function (n) { return n.value > caps[n.key]; }); }
    return a;
  }
  function lookWithBody(look, pos) {
    var b = normLook(look, pos), o = {};
    if (look) for (var k in look) if (Object.prototype.hasOwnProperty.call(look, k)) o[k] = look[k];
    o.heightIn = b.h; o.weightLb = b.w; o.wingspanIn = b.ws;
    return o;
  }
  // ------------------------------------------------------------------ Archetypes (contract v3)
  // Archetype = FAMILY (which skills define the player's game) + TIER (how good those skills are, in absolute terms)
  //           + optional MODIFIER (an adjective from a standout secondary skill, or from a second family).
  // keys: weight per attribute. Core keys (weight >= 0.8) define the family and its tier level; minor keys add flavour.
  // body: only on the few families that are about the body; they also need tier-2 attributes.
  var TIER_LABELS = [null, 'Developing', 'Established', 'Elite'];
  var ATTR_ADJ = { layup: 'Slashing', dunk: 'High-Flying', inside: 'Bruising', mid: 'Pull-Up', three: 'Sharpshooting', ft: 'Clutch',
    dribble: 'Shifty', pass: 'Playmaking', reb: 'Glass-Cleaning', perD: 'Lockdown', intD: 'Fortified', steal: 'Pickpocketing', block: 'Rim-Protecting' };
  // some hybrid words read better as a title AFTER the name: "Corner Sentinel Rim Protector"
  var ATTR_NOUN = { block: 'Rim Protector', reb: 'Glass Cleaner', intD: 'Paint Protector' };
  function bodyH(n) { return function (b) { return b.h >= n; }; }
  var ARCH_DEFS = [
    // ---- single skills
    { id: 'splash', names: ['Shooter', 'Splash Artist'], keys: { three: 1, ft: 0.3 },
      descs: ['Has a real stroke from deep. Range and consistency still coming.', 'Lives beyond the arc. Give an inch and it is wet.'] },
    { id: 'maestro', names: ['Mid-Range Shooter', 'Midrange Maestro'], keys: { mid: 1, ft: 0.3 },
      descs: ['Likes the elbow jumper. The pull-up is getting there.', 'Owns the elbow: pull-ups, fades and turnarounds all night.'] },
    { id: 'slasher', names: ['Driver', 'Rim Slasher'], keys: { layup: 1, dribble: 0.3 },
      descs: ['Attacks the basket and looks for layups.', 'Gets downhill and finishes through anything.'] },
    { id: 'highwire', names: ['Dunker', 'Highwire Act'], keys: { dunk: 1, layup: 0.3 },
      descs: ['Can throw it down when the lane opens.', 'Plays above the rim. Lobs, putbacks and posters.'] },
    { id: 'sculptor', names: ['Post Scorer', 'Post Sculptor'], keys: { inside: 1, mid: 0.2 },
      descs: ['Wants the ball on the block. Footwork is a work in progress.', 'Footwork for days. Carves defenders up on the low block.'] },
    { id: 'ankles', names: ['Ball Handler', 'Ankle Breaker'], keys: { dribble: 1, layup: 0.2 },
      descs: ['Comfortable with the ball. The handle is tightening up.', 'A handle so tight defenders end up on the floor.'] },
    { id: 'general', names: ['Passer', 'Floor General'], keys: { pass: 1, dribble: 0.4 },
      descs: ['Looks to set up teammates first.', 'Runs the show. Sees passes before they open.'] },
    { id: 'lockdown', names: ['Defender', 'Lockdown Warden'], keys: { perD: 1, steal: 0.3 },
      descs: ['Takes pride in guarding the ball.', 'Picks up the best scorer and erases them.'] },
    { id: 'pickpocket', names: ['Ball Hawk', 'Pickpocket'], keys: { steal: 1, perD: 0.3 },
      descs: ['Quick hands, likes to jump passing lanes.', 'Hands like a magician. Every passing lane is theirs.'] },
    { id: 'fortress', names: ['Post Defender', 'Paint Fortress'], keys: { intD: 1, reb: 0.3 },
      descs: ['Holds position in the paint and makes bigs work.', 'Walls off the paint with size and perfect positioning.'] },
    { id: 'reaper', names: ['Shot Blocker', 'Rim Reaper'], keys: { block: 1, intD: 0.3 },
      descs: ['Times a block now and then. Shooters notice.', 'Nothing gets to the rim without paying a toll.'] },
    { id: 'glass', names: ['Rebounder', 'Glass Eater'], keys: { reb: 1, intD: 0.2 },
      descs: ['Goes after every miss.', 'Every miss belongs to them. Owns the boards on both ends.'] },
    { id: 'whistle', names: ['Foul Shooter', 'Whistle Hunter'], keys: { ft: 1, layup: 0.5 },
      descs: ['Steady at the line. Draws a few fouls.', 'Attacks contact and lives at the free-throw line.'] },
    // ---- combos
    { id: 'bucket', names: ['Scorer', 'Bucket Getter'], keys: { layup: 1, mid: 1, three: 1, dunk: 0.5 }, adj: 'Three-Level', bonus: 2,
      descs: ['Can score a little from everywhere. The tools of a Bucket Getter are there.', 'Three levels of scoring. Just give them the rock.'] },
    { id: 'heatcheck', names: ['Jump Shooter', 'Heat Check'], keys: { mid: 1, three: 1, ft: 0.4 }, adj: 'Microwave', bonus: 1,
      descs: ['A jump shooter from mid-range and deep.', 'Never met a shot they did not like. Two makes and they are unconscious.'] },
    { id: 'iso', names: ['Shot Creator', 'Iso Assassin'], keys: { dribble: 1, mid: 1, three: 0.5 }, adj: 'Shot-Creating', bonus: 1,
      descs: ['Can create a look off the dribble.', 'Clear out a side and watch them go to work.'] },
    { id: 'dual', names: ['Combo Guard', 'Dual Threat'], keys: { dribble: 1, pass: 1, three: 0.8 }, adj: 'Dual-Threat', bonus: 1.5,
      descs: ['Handles, passes and shoots a bit of everything.', 'Runs the offense or takes over the scoring. Pick your poison.'] },
    { id: 'sentinel', names: ['3-and-D Wing', 'Corner Sentinel'], keys: { three: 1, perD: 1, steal: 0.3 }, adj: '3-and-D', bonus: 1.5,
      descs: ['Spots up from three and guards the perimeter.', 'Hits the open three, locks up the other team\'s best.'] },
    { id: 'twoway', names: ['Two-Way Player', 'Two-Way Engine'], keys: { layup: 0.8, mid: 0.8, three: 0.8, perD: 1, steal: 0.5 }, adj: 'Two-Way', bonus: 2,
      descs: ['Contributes on both ends of the floor.', 'Scores on one end, shuts it down on the other.'] },
    { id: 'wrecker', names: ['Finisher', 'Rim Wrecker'], keys: { layup: 1, dunk: 1, inside: 1 }, adj: 'Power-Finishing', bonus: 1.5,
      descs: ['Finishes around the rim with either hand.', 'Layups, dunks, hooks: anything inside goes in.'] },
    { id: 'lob', names: ['Rim Runner', 'Lob Magnet'], keys: { dunk: 1, reb: 0.8, block: 0.5 }, adj: 'Lob-Catching', bonus: 1,
      descs: ['Runs the floor and finishes at the rim.', 'Sets the screen, rolls hard and catches anything near the rim.'] },
    { id: 'putback', names: ['Garbage Man', 'Putback Artist'], keys: { reb: 1, inside: 1, dunk: 0.4 }, adj: 'Second-Chance', bonus: 1.5,
      descs: ['Cleans up misses around the basket.', 'Every miss is a second chance. Tip, putback, two points.'] },
    { id: 'anchor', names: ['Big Defender', 'Defensive Anchor'], keys: { intD: 1, block: 1, reb: 0.8 }, adj: 'Anchoring', bonus: 1.5,
      descs: ['Protects the paint and holds the glass.', 'The back line of the defence. Everything funnels to them.'] },
    { id: 'menace', names: ['Pest', 'Full-Court Menace'], keys: { perD: 1, steal: 1 }, adj: 'Menacing', bonus: 1.5,
      descs: ['Picks up full court and pesters ball handlers.', 'Ninety-four feet of pressure. Ball handlers hate the sight of them.'] },
    { id: 'curtain', names: ['Stopper', 'Iron Curtain'], keys: { perD: 1, intD: 1, steal: 0.6, block: 0.6 }, adj: 'Switchable', bonus: 2,
      descs: ['Can guard more than one position.', 'Switches onto anyone, one through five. No weak spot to hunt.'] },
    { id: 'glue', names: ['Role Player', 'Glue Guy'], keys: { pass: 0.8, perD: 0.8, reb: 0.8, intD: 0.4 }, adj: 'Gritty', bonus: 2,
      descs: ['Does the little things without the ball.', 'Makes the extra pass, defends, boxes out. Winning player.'] },
    { id: 'hustle', names: ['Energy Guy', 'Hustle Hound'], keys: { reb: 1, steal: 1, perD: 0.5 }, adj: 'Relentless', bonus: 1.5,
      descs: ['Plays hard, chases loose balls.', 'Dives for loose balls, crashes the glass, never stops moving.'] },
    { id: 'swiss', names: ['All-Rounder', 'Swiss Army Knife'], keys: { layup: 0.5, mid: 0.5, three: 0.5, pass: 0.5, reb: 0.5, perD: 0.5 }, adj: 'Versatile', special: 'swiss',
      descs: ['A bit of everything, nothing standing out yet.', 'No weaknesses. Fills whatever the team needs that night.'] },
    // ---- body families (need the frame AND tier-2 attributes, so they have no basic tier-1 name)
    { id: 'unicorn', names: ['Unicorn', 'Unicorn'], keys: { three: 1, block: 1, dribble: 0.4 }, bonus: 9, body: '7\'0" or taller', req: bodyH(84),
      descs: ['', 'Seven feet of range, handle and rim protection. Should not exist.'] },
    { id: 'stretch', names: ['Stretch Tower', 'Stretch Tower'], keys: { three: 1, mid: 0.4, reb: 0.4 }, bonus: 5, body: '6\'9" or taller', req: bodyH(81),
      descs: ['', 'A big who drags rim protectors out to the arc.'] },
    { id: 'pocket', names: ['Pocket Rocket', 'Pocket Rocket'], keys: { dribble: 1, layup: 1, steal: 0.5 }, bonus: 4, body: '6\'2" or shorter', req: function (b) { return b.h <= 74; },
      descs: ['', 'Small, fast and fearless. Blink and they are at the rim.'] },
    { id: 'jumbo', names: ['Jumbo Creator', 'Jumbo Creator'], keys: { pass: 1, dribble: 1, mid: 0.4 }, bonus: 5, body: 'Guard (PG/SG), 6\'6" or taller', req: function (b, pos) { return b.h >= 78 && (pos === 'PG' || pos === 'SG'); },
      descs: ['', 'Oversized guard who sees over the whole defence.'] },
    { id: 'pointfwd', names: ['Point Forward', 'Point Forward'], keys: { pass: 1, dribble: 0.5, reb: 0.5 }, bonus: 5, body: 'Forward (SF/PF), 6\'7" or taller', req: function (b, pos) { return b.h >= 79 && (pos === 'SF' || pos === 'PF'); },
      descs: ['', 'A forward\'s frame with a point guard\'s eyes.'] },
    { id: 'fulcrum', names: ['Fulcrum', 'Fulcrum'], keys: { pass: 1, inside: 0.8, reb: 0.4 }, bonus: 5, body: '6\'9" or taller', req: bodyH(81),
      descs: ['', 'A big who runs the offense from the high post.'] },
    { id: 'enforcer', names: ['Enforcer', 'Enforcer'], keys: { intD: 1, reb: 1, inside: 0.4 }, bonus: 1, body: '255 lb or heavier', req: function (b) { return b.w >= 255; },
      descs: ['', 'Physical, mean, and protective of every teammate.'] },
    { id: 'bully', names: ['Paint Bully', 'Paint Bully'], keys: { inside: 1, dunk: 0.8, reb: 0.5 }, bonus: 3, body: '240 lb or heavier', req: function (b) { return b.w >= 240; },
      descs: ['', 'Pure power. Bodies people on the way to the rim.'] }
  ];
  var ARCH_BY_ID = {};
  ARCH_DEFS.forEach(function (A) {
    ARCH_BY_ID[A.id] = A;
    A.keyList = Object.keys(A.keys).sort(function (x, y) { return A.keys[y] - A.keys[x]; });
    A.core = A.keyList.filter(function (k) { return A.keys[k] >= 0.8; });
    if (!A.core.length) A.core = A.special === 'swiss' ? [] : [A.keyList[0]];
    A.wsum = 0; for (var k in A.keys) A.wsum += A.keys[k];
    A.adj = A.adj || (A.core.length === 1 ? ATTR_ADJ[A.core[0]] : null);
    A.words = (A.names[1] + ' ' + A.names[0]).toLowerCase().split(/[\s-]+/);
  });
  var ARCH_MODIFIERS = ATTR_KEYS.map(function (k) { return { key: k, adj: ATTR_ADJ[k], noun: ATTR_NOUN[k] || null }; })
    .concat(ARCH_DEFS.filter(function (A) { return A.core.length !== 1 && !A.body && !A.special && A.adj; }).map(function (A) { return { key: A.id, adj: A.adj }; }));

  function archVals(attrs) { var a = attrs || {}, o = {}; ATTR_KEYS.forEach(function (k) { o[k] = +a[k] || 0; }); return o; }
  function byValue(v) { return ATTR_KEYS.slice().sort(function (x, y) { return v[y] - v[x] || ATTR_KEYS.indexOf(x) - ATTR_KEYS.indexOf(y); }); }
  // contract v4: the tier comes ONLY from the values of the family's defining attributes — never OVR, never the rest of
  // the player's game.
  //  - single-skill family: that one rating (75 Layup -> Rim Slasher, 95 Dribbling -> Ankle Breaker, Elite).
  //  - combo family: the mean of its core ratings, but every core rating must pull its weight: level = min(mean, lowest + 6)
  //    (80/80/80 -> 80; 95/80/62 -> 68, still a basic "Scorer").
  //  - All-Rounder / Swiss Army Knife: the player's SWISS_N-th best rating ("8 skills at 72+").
  var COMBO_SLACK = 6, SWISS_N = 8;
  function famLevel(A, v) {
    if (A.special === 'swiss') return v[byValue(v)[SWISS_N - 1]];
    var c = A.core.map(function (k) { return v[k]; });
    if (c.length === 1) return c[0];
    return Math.min(mean(c), Math.min.apply(null, c) + COMBO_SLACK);
  }
  // the attributes that define the family (and its tier), best first
  function famDefKeys(A, v) {
    if (A.special === 'swiss') return byValue(v).slice(0, SWISS_N);
    return A.core.slice().sort(function (x, y) { return v[y] - v[x]; });
  }
  // how well the family's skills stand out from the rest of this player's game (relative: adding the same number to
  // every rating changes nothing, so a low overall never hides a spike)
  function famShape(A, v) {
    var num = 0, mn = 99, oth = [];
    for (var k in A.keys) num += A.keys[k] * v[k];
    A.core.forEach(function (k) { mn = Math.min(mn, v[k]); });
    ATTR_KEYS.forEach(function (k) { if (!(k in A.keys)) oth.push(v[k]); });
    return 0.75 * (num / A.wsum) + 0.25 * mn - mean(oth);
  }
  function archScores(v, look, pos) {
    pos = normPos(pos);
    var nb = normLook(look, pos), b = { h: nb.h, w: nb.w, bulk: nb.w - expWeight(nb.h) };
    var all = ATTR_KEYS.map(function (k) { return v[k]; }).sort(function (x, y) { return y - x; }).slice(0, 10);
    var m10 = mean(all), sd10 = Math.sqrt(mean(all.map(function (x) { return (x - m10) * (x - m10); })));
    var out = [];
    ARCH_DEFS.forEach(function (A) {
      var lvl = famLevel(A, v);
      if (A.body && (lvl < TIER2 || !A.req(b, pos))) return;
      // All-around: a flat profile (no skill standing out) at any level; the tier then says how good the whole game is
      var s = A.special === 'swiss' ? 11 - sd10 * 1.1 : famShape(A, v) + (A.bonus || 0);
      out.push({ A: A, s: s, lvl: lvl });
    });
    return out.sort(function (x, y) { return y.s - x.s; });
  }
  function tierOf(lvl) { return lvl >= TIER3 ? 3 : lvl >= TIER2 ? 2 : 1; }
  function aOrAn(w) { return /^[AEIOU8]/.test(w) ? 'an' : 'a'; }
  // Hybrid words: up to TWO modifiers in front of the primary name -> "(secondary) (secondary) (primary)",
  // e.g. "Two-Way Shot-Creating Corner Sentinel". Candidates: a skill spiking above the rest, a second combo family
  // that also qualifies, or Two-Way (elite on both ends). Strongest two win; broad (family) words go first.
  var OFF_KEYS = ['layup', 'dunk', 'inside', 'mid', 'three'], DEF_KEYS = ['perD', 'intD', 'steal', 'block'];
  function top2(v, keys) { var x = keys.map(function (k) { return v[k]; }).sort(function (p, q) { return q - p; }); return (x[0] + x[1]) / 2; }
  var OFF_SIDE = OFF_KEYS.concat(['ft', 'dribble', 'pass']), DEF_SIDE = DEF_KEYS.concat(['reb']);
  function catOf(F) {
    if (F.core.every(function (k) { return OFF_SIDE.indexOf(k) >= 0; })) return 'off';
    if (F.core.every(function (k) { return DEF_SIDE.indexOf(k) >= 0; })) return 'def';
    return null;
  }
  // Rebounding that stands out FOR THE POSITION (an 82 on a guard) earns Glass Cleaner even if it is not near the top skills
  var REB_POS = { PG: 74, SG: 76, SF: 80, PF: 86, C: 88 };
  function archModifiers(A, lvl, v, scores, pos) {
    var nonCore = ATTR_KEYS.filter(function (k) { return A.core.indexOf(k) < 0; });
    var om = mean(nonCore.map(function (k) { return v[k]; }));
    var cands = [];
    var ok = function (adj) { return adj.toLowerCase().split(/[\s-]+/).every(function (w) { return A.words.indexOf(w) < 0; }); };
    var offer = function (c) { if (ok(c.adj)) cands.push(c); };
    ATTR_KEYS.forEach(function (k) {
      var x = v[k], inFam = k in A.keys;
      if (A.core.length === 1 && k === A.core[0]) return;
      if (inFam && A.core.length > 1 && A.core.indexOf(k) >= 0) { // a core skill that spikes far above the family level
        if (x >= 85 && x >= lvl + 8) offer({ adj: ATTR_ADJ[k], key: k, keys: [k], m: x - lvl - 8 + 1 });
        return;
      }
      if (inFam && A.core.length === 1) return;   // a single-skill family's own side skill says nothing new
      var thr = Math.max(80, lvl - 6) + (k === 'ft' ? 6 : 0) + (inFam ? 4 : 0);
      // a big-man skill on a non-defensive player (a guard with 95 Block) is remarkable: it earns its title
      var rare = ATTR_NOUN[k] && catOf(A) !== 'def' ? 8 : 0;
      if (inFam && x < lvl + 3) return;   // a side skill of the family must stand above the family's level to earn a word
      if (x >= thr && x >= om + 9) offer({ adj: ATTR_ADJ[k], key: k, keys: [k], m: x - thr + rare });
    });
    (scores || []).forEach(function (sc) { // a second combo family that also qualifies at tier 2
      var G = sc.A;
      if (G === A || G.body || G.special || G.core.length < 2 || !G.adj || G.id === 'twoway' || sc.lvl < 76 || sc.s < 6) return;
      var fresh = G.core.filter(function (k) { return A.core.indexOf(k) < 0; });
      if (catOf(G) && catOf(G) === catOf(A) && fresh.length < G.core.length) return;   // "Anchoring Rim Reaper" says the same thing twice
      if (fresh.length < G.core.length - (G.core.length >= 3 ? 1 : 0)) return;   // must add something the primary doesn't already say
      offer({ adj: G.adj, fam: G.id, keys: G.core, m: sc.lvl - 76 + 2, broad: true });
    });
    if (A.core.indexOf('reb') < 0 && !cands.some(function (c) { return c.key === 'reb'; })) {
      var rt = REB_POS[pos] || 84;
      if (v.reb >= rt) offer({ adj: ATTR_ADJ.reb, key: 'reb', keys: ['reb'], m: v.reb - rt + 4 });
    }
    // Two-Way: elite on both ends (best two scoring skills AND best two defensive skills at 84+)
    if (A.id !== 'twoway') {
      var off = top2(v, OFF_KEYS), def = top2(v, DEF_KEYS);
      var t2 = function (keys) { return keys.slice().sort(function (p, q) { return v[q] - v[p]; }).slice(0, 2); };
      if (off >= 84 && def >= 84) offer({ adj: 'Two-Way', fam: 'twoway', keys: ['_twoway'],   // a whole-game word: never hides a specific spike
        top: t2(OFF_KEYS).concat(t2(DEF_KEYS)), m: Math.min(off, def) - 84 + 14, broad: true });   // Two-Way wins whenever it fits
    }
    cands.sort(function (x, y) { return y.m - x.m; });
    var picked = [], used = {}, covered = {};
    var within = function (a, b) { return a.keys.every(function (k) { return b.keys.indexOf(k) >= 0; }); };
    // one word that covers another ("Three-Level" = "Microwave" + finishing): keep the bigger one, free the slot
    cands = cands.filter(function (c) { return !cands.some(function (d) { return d !== c && d.fam && c.fam && within(c, d) && d.keys.length > c.keys.length; }); });
    cands.forEach(function (c) {
      if (picked.length >= 2 || used[c.adj]) return;
      if (picked.length && c.keys.every(function (k) { return covered[k]; })) return;   // says nothing new
      var words = c.adj.toLowerCase().split(/[\s-]+/);
      if (picked.some(function (p) { return p.adj.toLowerCase().split(/[\s-]+/).some(function (w) { return words.indexOf(w) >= 0; }); })) return;
      picked.push(c); used[c.adj] = 1; c.keys.forEach(function (k) { covered[k] = 1; });
    });
    // broad words read better first: "Two-Way Shot-Creating", "Three-Level Sharpshooting"
    var rk = function (c) { return c.adj === 'Two-Way' ? 2 : c.broad ? 1 : 0; };
    picked.sort(function (x, y) { return rk(y) - rk(x) || y.m - x.m; });
    return picked;
  }
  // What it takes to reach the next tier of THIS family: raise the weakest defining rating(s) one point at a time.
  // -> { tier, key, value, needs:[{key,value}], capped } (key/value = the biggest single raise) or null at the top / unreachable.
  function nextTierOf(A, v, tier, look, pos) {
    if (tier >= 3) return null;
    var thr = tier >= 2 ? TIER3 : TIER2, w = copy(v), keys = famDefKeys(A, v);
    for (var g = 0; g < 600 && famLevel(A, w) < thr; g++) {
      var lo = null;
      keys.forEach(function (k) { if (w[k] < 99 && (!lo || w[k] < w[lo])) lo = k; });
      if (!lo) break;
      w[lo]++;
    }
    if (famLevel(A, w) < thr) return null;
    var needs = keys.filter(function (k) { return w[k] > v[k]; }).map(function (k) { return { key: k, value: w[k] }; });
    if (!needs.length) return null;
    var main = needs.slice().sort(function (x, y) { return (y.value - v[y.key]) - (x.value - v[x.key]); })[0];
    var capped = look ? needs.some(function (n) { return n.value > capFor(look, n.key, pos); }) : false;
    return { tier: tier + 1, key: main.key, value: main.value, needs: needs, capped: capped };
  }
  // plain-language tier rule for a family (for the archetype guide)
  function tierRuleText(A) {
    if (A.special === 'swiss') return 'An even game with nothing standing out. ' + SWISS_N + ' ratings at ' + TIER2 + '+ = ' + A.names[1] + ' (below: ' + A.names[0] + '); ' + SWISS_N + ' at ' + TIER3 + '+ = Elite.';
    var L = A.core.map(function (k) { return ATTR_LABELS[k]; });
    if (L.length === 1) return (A.body ? A.body + '. ' : '') + L[0] + ' ' + TIER2 + '+ = ' + A.names[1] + (A.names[0] !== A.names[1] ? ' (below: ' + A.names[0] + ')' : '') + '; ' + TIER3 + '+ = Elite.';
    var list = L.slice(0, -1).join(', ') + ' & ' + L[L.length - 1];
    return (A.body ? A.body + '. ' : '') + list + ' averaging ' + TIER2 + '+ with none below ' + (TIER2 - COMBO_SLACK) + ' = ' + A.names[1] +
      (A.names[0] !== A.names[1] ? ' (below: ' + A.names[0] + ')' : '') + '; averaging ' + TIER3 + '+ with none below ' + (TIER3 - COMBO_SLACK) + ' = Elite.';
  }
  function modDesc(mod, v) {
    if (mod.adj === 'Two-Way') return 'Elite on both ends of the floor.';
    if (mod.fam) return 'Doubles as ' + aOrAn(ARCH_BY_ID[mod.fam].names[1]) + ' ' + ARCH_BY_ID[mod.fam].names[1] + '.';
    return 'Plus a standout ' + ATTR_LABELS[mod.key] + ' (' + Math.round(v[mod.key]) + ').';
  }
  function archResult(A, lvl, v, scores, look, pos) {
    var tier = tierOf(lvl), base = A.names[tier >= 2 ? 1 : 0], mods = tier >= 2 ? archModifiers(A, lvl, v, scores, pos) : [];
    var desc = tier >= 2 ? A.descs[1] : A.descs[0] || A.descs[1];
    if (tier === 3) desc += ' Elite: among the very best at it.';
    mods.forEach(function (m) { desc += ' ' + modDesc(m, v); });
    // words go in front ("Two-Way Shot-Creating …") unless the skill reads better as a title after the name
    // ("… Corner Sentinel Rim Protector"); at most one title after.
    var pre = [], post = null, baseWords = base.toLowerCase().split(/[\s-]+/);
    mods.forEach(function (m) {
      var noun = m.key && ATTR_NOUN[m.key];
      if (noun && !post && noun.toLowerCase().split(' ').every(function (w) { return baseWords.indexOf(w) < 0; })) { post = noun; m.word = noun; m.after = true; }
      else { pre.push(m.adj); m.word = m.adj; }
    });
    var modStr = mods.length ? mods.map(function (m) { return m.word; }).join(' · ') : null;
    var full = (pre.length ? pre.join(' ') + ' ' : '') + base + (post ? ' ' + post : '');
    return { id: A.id, family: A.id, tier: tier, tierLabel: TIER_LABELS[tier], base: base, modifier: modStr,
      modifiers: mods.map(function (m) { return m.word; }), prefix: pre, suffix: post,
      name: full, desc: desc, level: Math.round(lvl),
      definedBy: famDefKeys(A, v).map(function (k) { return { key: k, value: Math.round(v[k]) }; }),
      modKey: mods.length ? (mods[0].key || mods[0].fam) : null,
      modKeys: mods.map(function (m) { return m.key || m.fam; }),
      next: nextTierOf(A, v, tier, look, pos) };
  }
  // currentId (optional): keep the current family unless another one is clearly better (avoids flip-flopping)
  function archetypeOf(attrs, look, pos, currentId, margin) {
    var v = archVals(attrs), sc = archScores(v, look, pos), best = sc[0];
    if (!best) best = { A: ARCH_BY_ID.swiss, s: 0, lvl: famLevel(ARCH_BY_ID.swiss, v) };
    if (currentId && currentId !== best.A.id) {
      for (var i = 1; i < sc.length; i++) if (sc[i].A.id === currentId && best.s - sc[i].s < (margin || 2.5)) { best = sc[i]; break; }
    }
    return archResult(best.A, best.lvl, v, sc, look, normPos(pos));
  }
  // Projected profile: every attribute grows toward its career cap (body + position), the player's relatively stronger
  // skills the most, so the projection keeps the current direction; the total stays within TOTAL_MAX.
  // growth 0..1 (age); 1 = a full career ahead.
  function projectAttrs(attrs, look, growth, pos) {
    var v = archVals(attrs), vals = ATTR_KEYS.map(function (k) { return v[k]; }), m = mean(vals);
    var sd = Math.max(5, Math.sqrt(mean(vals.map(function (x) { return (x - m) * (x - m); }))));
    var g = growth == null ? 1 : clamp(growth, 0, 1), o = {}, gain = {}, gsum = 0;
    var rank = byValue(v);
    ATTR_KEYS.forEach(function (k) {
      var r = rank.indexOf(k), z = (v[k] - m) / sd, c = Math.max(v[k], capFor(look, k, pos));
      var f = clamp(0.3 + 0.16 * z + (r < 3 ? 0.2 : r < 5 ? 0.1 : 0), 0.04, 0.7) * g;
      gain[k] = (c - v[k]) * f; gsum += gain[k];
    });
    var room = Math.max(0, TOTAL_MAX - totalAttrs(v)), fb = gsum > room ? room / gsum : 1;
    ATTR_KEYS.forEach(function (k) { o[k] = Math.floor(v[k] + gain[k] * fb + (fb < 1 ? 0 : 0.5)); });
    return o;
  }
  function growthFor(age) { return age == null || age <= 24 ? 1 : clamp((31 - age) / 7, 0, 1); }
  // age (optional): older players have less growth left. The current family is kept unless the projection clearly points elsewhere.
  function potentialOf(attrs, look, pos, age, caps) {
    var cur = archetypeOf(attrs, look, pos);
    var projected = projectAttrs(attrs, look, growthFor(age), normPos(pos));
    if (caps) Object.keys(caps).forEach(function (k) { projected[k] = caps[k]; });
    var pot = archetypeOf(projected, look, pos, cur.tier >= 2 ? cur.id : null, 6);
    // same family: keep the hybrid word the player already earned so potential follows their current path
    if (pot.id === cur.id && cur.modifier && pot.modifier !== cur.modifier) {
      var o = {}; for (var k in pot) o[k] = pot[k];
      // keep the hybrid words already earned (same family), topped up from the projection, max two
      var pre = (cur.prefix || []).slice(), post = cur.suffix || null, n = pre.length + (post ? 1 : 0);
      (pot.prefix || []).forEach(function (m) { if (n < 2 && pre.indexOf(m) < 0) { pre.push(m); n++; } });
      if (!post && pot.suffix && n < 2) { post = pot.suffix; n++; }
      o.prefix = pre; o.suffix = post; o.modifiers = pre.concat(post ? [post] : []); o.modifier = o.modifiers.join(' · ');
      o.modKey = cur.modKey; o.name = (pre.length ? pre.join(' ') + ' ' : '') + pot.base + (post ? ' ' + post : '');
      if (cur.tier === pot.tier && n === (cur.modifiers || []).length) o.desc = cur.desc;
      pot = o;
    }
    return pot;
  }
  function setArch(p, pos, keepId) {
    p.archetype = archetypeOf(p.attrs, p.look, pos, keepId);
    p.potential = potentialOf(p.attrs, p.look, pos, p.age, p.cmCaps);
    return p.archetype;
  }

  // ------------------------------------------------------------------ People generation
  function randomLook(st, pos, opts) {
    opts = opts || {};
    var h, w;
    if (opts.heightIn) h = opts.heightIn;
    else {
      h = POS_H[pos] + gauss(st) * POS_HSD[pos];
      if (chance(st, 0.06)) h += (chance(st, 0.5) ? 1 : -1) * (2.5 + rnd(st) * 2.5);   // outliers
      h = clamp(Math.round(h), HEIGHT_MIN, HEIGHT_MAX);
    }
    if (opts.weightLb) w = opts.weightLb;
    else {
      w = expWeight(h) + POS_WB[pos] + gauss(st) * 9;
      if (chance(st, 0.07)) w += chance(st, 0.6) ? 18 + rnd(st) * 22 : -(12 + rnd(st) * 12);
      w = clamp(Math.round(w), WEIGHT_MIN, WEIGHT_MAX);
    }
    var ape;
    if (opts.wingspanIn) ape = opts.wingspanIn - h;
    else {   // ape index: typical +4 (sd ~2.4), a few long-armed (+8..+10) and short-armed (-2..0) outliers
      ape = APE_DEF + gauss(st) * 2.4;
      if (chance(st, 0.06)) ape = 8 + rnd(st) * 2.4;
      else if (chance(st, 0.05)) ape = -2 + rnd(st) * 2.4;
    }
    var wr = wsRange(h), ws = clamp(Math.round(h + ape), wr[0], wr[1]);
    var hair = pick(st, HAIRS);
    return { skin: ri(st, 0, 5), hair: hair, wingspanIn: ws,
      hairColor: chance(st, 0.72) ? pick(st, HAIR_COLORS.slice(0, 3)) : pick(st, HAIR_COLORS),
      headband: chance(st, 0.12) ? pick(st, ['#ff5a4e', '#2ec4b6', '#ffd23f', '#f4f1ff', '#14122b']) : null,
      shoes: pick(st, SHOE_COLORS), heightIn: h, weightLb: w, beard: chance(st, 0.25) };
  }

  function nameTaken(st, full) {
    var L = st.league;
    if (!L) return false;
    L._names = L._names || buildNameSet(st);
    return !!L._names[full];
  }
  function buildNameSet(st) {
    var s = {};
    (st.league.teams || []).forEach(function (t) {
      t.roster.forEach(function (r) { s[r.name] = 1; });
      if (t.coach) s[t.coach.name] = 1;
    });
    SUPERSTARS.forEach(function (x) { s[x.first + ' ' + x.last] = 1; });
    if (st.player && !st._officialBuild) s[st.player.name] = 1;
    if (st.col) st.col.pl.concat(st.col.hs).forEach(function (k) { s[k.pop ? k[1] + ' ' + k[2] : k.f + ' ' + k.l] = 1; });   // v103: nobody in the pros shares a name with a college player
    return s;
  }
  function claimName(st, full) { st.league._names = st.league._names || buildNameSet(st); st.league._names[full] = 1; }
  function genName(st, surnames, firstPool) {
    for (var tries = 0; tries < 200; tries++) {
      var f = pick(st, firstPool || FIRST), l = pick(st, LAST), full = f + ' ' + l;
      if (surnames && surnames[l] && tries < 150) continue;
      if (nameTaken(st, full)) continue;
      claimName(st, full);
      if (surnames) surnames[l] = 1;
      return { first: f, last: l, name: full };
    }
    var n = { first: pick(st, FIRST), last: pick(st, LAST) + '-' + ri(st, 2, 99) };
    n.name = n.first + ' ' + n.last; claimName(st, n.name);
    return n;
  }

  // flavour weights by position (family ids); body families only for players good enough to reach tier 2
  var FLAVORS = {
    PG: { general: 3, ankles: 2, dual: 2.5, pocket: 2.4, splash: 1, iso: 1.2, pickpocket: 1, menace: 1, bucket: 1.2, whistle: 0.6, slasher: 1, jumbo: 1.3, heatcheck: 0.5, swiss: 0.5, lockdown: 0.8, sentinel: 0.4 },
    SG: { splash: 2, maestro: 1.4, sentinel: 2, bucket: 1.8, iso: 1.4, heatcheck: 0.9, slasher: 1, lockdown: 1, dual: 0.8, whistle: 0.8, highwire: 0.8, pickpocket: 0.8, menace: 0.8, jumbo: 1, twoway: 1, ankles: 0.6 },
    SF: { sentinel: 1.6, bucket: 1.4, slasher: 1, highwire: 1, twoway: 1.6, pointfwd: 1.4, lockdown: 1, swiss: 1, glue: 1, hustle: 1, maestro: 0.8, wrecker: 1, curtain: 1, splash: 0.6, iso: 0.6, heatcheck: 0.3 },
    PF: { stretch: 1.4, sculptor: 1, bully: 1, highwire: 0.6, glass: 1, pointfwd: 0.9, fortress: 1, hustle: 0.8, glue: 0.8, enforcer: 1.1, lob: 1, putback: 1, wrecker: 1, anchor: 0.8, curtain: 0.6, fulcrum: 0.5, reaper: 0.6 },
    C: { reaper: 1.4, fortress: 1, glass: 1.4, anchor: 1.4, bully: 0.9, lob: 1.4, stretch: 0.9, fulcrum: 0.9, unicorn: 1.3, sculptor: 1, enforcer: 1.1, putback: 1 }
  };
  // secondary skills that make sense as a hybrid spike, by position
  var SPIKES = {
    PG: ['three', 'perD', 'steal', 'pass', 'dribble', 'mid', 'layup'], SG: ['three', 'mid', 'perD', 'dribble', 'steal', 'layup', 'dunk', 'pass'],
    SF: ['three', 'perD', 'dunk', 'layup', 'pass', 'reb', 'mid', 'steal', 'block'], PF: ['reb', 'block', 'three', 'inside', 'dunk', 'intD', 'pass', 'mid'],
    C: ['reb', 'block', 'intD', 'inside', 'dunk', 'pass', 'three', 'mid']
  };
  function pickFlavor(st, pos, target) {
    var F = FLAVORS[pos] || FLAVORS.SF, items = Object.keys(F).filter(function (id) { return target >= 68 || !ARCH_BY_ID[id].body; });
    return wpick(st, items, function (id) { return F[id]; });
  }
  function pickSpike(st, pos, fl, target) {
    var A = ARCH_BY_ID[fl], p = clamp((target - 58) / 24, 0, 0.75);
    if (!A || !chance(st, p)) return null;
    var c = (SPIKES[pos] || SPIKES.SF).filter(function (k) { return A.core.length > 1 ? true : k !== A.core[0]; });
    return c.length ? pick(st, c) : null;
  }
  // body tweaks that make a flavour plausible (shot blockers and stoppers tend to be long, pure shooters compact)
  var FLAVOR_APE = { reaper: [6, 9], anchor: [5, 8], lockdown: [5, 8], pickpocket: [5, 8], menace: [5, 8], curtain: [5, 8],
    sentinel: [4, 7], lob: [4, 7], twoway: [4, 7], splash: [0, 4], heatcheck: [1, 4], whistle: [1, 4], stretch: [1, 4], maestro: [1, 5] };
  function flavorBody(st, fl, pos, look) {
    var ape = (look.wingspanIn || look.heightIn + APE_DEF) - look.heightIn;
    if (fl === 'pocket') look.heightIn = Math.min(look.heightIn, ri(st, 69, 74));
    if (fl === 'unicorn') look.heightIn = Math.max(look.heightIn, ri(st, 84, 87));
    if (fl === 'jumbo') look.heightIn = Math.max(look.heightIn, ri(st, 78, 80));
    if (fl === 'stretch' || fl === 'fulcrum') look.heightIn = Math.max(look.heightIn, ri(st, 81, 83));
    if (fl === 'pointfwd') look.heightIn = Math.max(look.heightIn, ri(st, 79, 81));
    if (fl === 'enforcer') look.weightLb = Math.max(look.weightLb, ri(st, 256, 290));
    if (fl === 'bully') look.weightLb = Math.max(look.weightLb, ri(st, 242, 275));
    if (fl === 'highwire' || fl === 'lob') look.weightLb = Math.min(look.weightLb, Math.round(expWeight(look.heightIn) + POS_WB[pos] - ri(st, 0, 10)));
    var fa = FLAVOR_APE[fl];
    if (fa && chance(st, 0.7)) ape = clamp(ape, fa[0], fa[1] + rnd(st));
    look.heightIn = clamp(look.heightIn, HEIGHT_MIN, HEIGHT_MAX);
    look.weightLb = clamp(look.weightLb, WEIGHT_MIN, WEIGHT_MAX);
    setApe(look, ape);
  }
  function setApe(look, ape) { var r = wsRange(look.heightIn); look.wingspanIn = clamp(Math.round(look.heightIn + ape), r[0], r[1]); }

  // ---- League ratings (contract v5): LATENT TALENTS x BODY CAPS.
  // Every league player has five correlated talents (0..1): shooting touch, finishing/athleticism, handle/vision,
  // perimeter defence, interior defence/rebounding. Each rating is
  //     rating = 25 + (bodyCap - 25) x fraction,      fraction = sum(load x talent) + a small per-skill wobble
  // so the body caps shape every profile, related skills move together (three/mid/ft share the shooting touch,
  // perD/steal the perimeter talent, intD/block/reb the paint talent, layup/dunk athleticism), and a 99 needs a 99-cap
  // body AND an all-time talent. The overall level g (talent = g + this player's lean) is solved so ovrFor() hits the
  // player's target; the family (flavour) and the hybrid spike only tilt the talents a little.
  var TALENTS = ['shoot', 'finish', 'handle', 'perim', 'paint'];
  var TALENT_LOAD = {
    layup: { finish: 0.6, handle: 0.4 }, dunk: { finish: 1 }, inside: { finish: 0.5, paint: 0.5 },
    mid: { shoot: 0.85, handle: 0.15 }, three: { shoot: 1 }, ft: { shoot: 1 },
    dribble: { handle: 1 }, pass: { handle: 1 },
    reb: { paint: 0.7, finish: 0.3 }, perD: { perim: 1 }, intD: { paint: 1 }, steal: { perim: 0.7, handle: 0.3 }, block: { paint: 0.8, finish: 0.2 }
  };
  var DOM_TALENT = {};   // the main talent behind each rating
  ATTR_KEYS.forEach(function (k) { var L = TALENT_LOAD[k], b = null; for (var t in L) if (!b || L[t] > L[b]) b = t; DOM_TALENT[k] = b; });
  // what each position practises every day (talent lean)
  var ROLE_LEAN = { PG: { handle: 0.07, paint: -0.06 }, SG: { shoot: 0.04, paint: -0.04 }, SF: {}, PF: { paint: 0.04, handle: -0.04 },
    C: { paint: 0.07, handle: -0.06, shoot: -0.03 } };
  var GEN_FLOOR = 25, TAL_KNEE = 0.86;
  // a talent above the knee saturates smoothly toward 1 (an all-time skill is rare even for stars)
  function talSat(x) { return x <= TAL_KNEE ? Math.max(0.02, x) : TAL_KNEE + (1 - TAL_KNEE) * (1 - Math.exp(-(x - TAL_KNEE) / (1 - TAL_KNEE))); }
  function talentPlan(st, pos, fl, spike, emph) {
    var z = {}, spec = {}, A = ARCH_BY_ID[fl], lean = ROLE_LEAN[pos] || {}, t, k;
    TALENTS.forEach(function (x) { z[x] = gauss(st) * 0.085 + (lean[x] || 0); });
    ATTR_KEYS.forEach(function (x) { spec[x] = gauss(st) * (x === 'pass' ? 0.04 : 0.025); });
    if (A && A.special === 'swiss') TALENTS.forEach(function (x) { z[x] *= 0.35; });
    else if (A) {
      var add = {};
      for (k in A.keys) {
        var L = TALENT_LOAD[k];
        for (t in L) add[t] = (add[t] || 0) + 0.2 * emph * A.keys[k] * L[t];
        spec[k] += (A.keys[k] >= 0.8 ? 0.045 : 0.015) * emph;
      }
      for (t in add) z[t] += Math.min(0.24 * emph, add[t]);
      // the family's skills stand out a little from their siblings (a Splash Artist's three sits a few points above the
      // mid-range, a Unicorn's block above its rebounding)
      ATTR_KEYS.forEach(function (x) {
        if (x in A.keys) return;
        if (A.core.some(function (c) { return DOM_TALENT[x] === DOM_TALENT[c]; })) spec[x] -= (A.core.length === 1 ? 0.04 : 0.02) * emph;
      });
    }
    if (spike && TALENT_LOAD[spike]) {
      for (t in TALENT_LOAD[spike]) z[t] += 0.09 * emph * TALENT_LOAD[spike][t];
      spec[spike] += 0.035 * emph;
    }
    return { z: z, spec: spec };
  }
  function talentAttrs(plan, caps, g, sp) {
    var a = {}, tl = {};
    TALENTS.forEach(function (t) { tl[t] = talSat(g + plan.z[t] * sp); });
    ATTR_KEYS.forEach(function (k) {
      var L = TALENT_LOAD[k], f = plan.spec[k] * sp;
      for (var t in L) f += L[t] * tl[t];
      a[k] = clamp(Math.round(GEN_FLOOR + (caps[k] - GEN_FLOOR) * clamp(f, 0, 1)), ATTR_MIN, caps[k]);
    });
    return a;
  }
  // solve the overall level g so the OVR hits the target; specialise (stretch the leans) if the sum passes SHAPE_MAX
  function solveTalents(plan, caps, pos, target) {
    var a, sp = 1;
    for (var tries = 0; tries < 8; tries++) {
      var lo = -0.6, hi = 1.6;
      for (var it = 0; it < 22; it++) { var mid = (lo + hi) / 2; if (shapeOvr(talentAttrs(plan, caps, mid, sp), pos) < target) lo = mid; else hi = mid; }
      a = talentAttrs(plan, caps, hi, sp); a._g = hi;
      if (totalAttrs(a) <= SHAPE_MAX) return a;
      sp += 0.25;
    }
    return a;
  }
  // Build a league player. o: { pos, ovr, flavor?, spike?, look?, name?, age?, maxOvr? }
  function genPlayer(st, o, surnames) {
    var pos = o.pos, maxO = o.maxOvr || 99, target = clamp(o.ovr, 38, maxO);
    var way = o.way || null, fl = o.flavor || (way ? wpick(st, Object.keys(way.fl), function (k) { return way.fl[k]; }) : pickFlavor(st, pos, target)), spike = o.spike !== undefined ? o.spike : pickSpike(st, pos, fl, target);
    var look = o.look || randomLook(st, pos);
    if (!o.look) flavorBody(st, fl, pos, look);
    if (!o.look) {   // keep bodies believable for the position
      var HR_ = { PG: [69, 79], SG: [72, 81], SF: [75, 83], PF: [77, 85], C: [80, 88] }[pos] || [69, 88];
      var ape0 = look.wingspanIn - look.heightIn;
      if (way) HR_ = way.h;
      look.heightIn = clamp(look.heightIn, HR_[0], HR_[1]);
      var ew = expWeight(look.heightIn) + POS_WB[pos];
      look.weightLb = clamp(look.weightLb, Math.max(WEIGHT_MIN, Math.round(ew - 30)), Math.min(WEIGHT_MAX, Math.round(ew + 40)));
      setApe(look, ape0);
    } else if (!look.wingspanIn) setApe(look, APE_DEF);
    // a 99 is for the league's elite only (OVR 90+ targets), and only in their specialty (the family's defining skills
    // or the hybrid spike) when the body allows it; every other rating tops out at 97-98
    var caps = {}, FA = ARCH_BY_ID[fl], spec99 = function (k) { return target >= 90 && ((FA && FA.core.indexOf(k) >= 0) || k === spike); };
    var OM = OriginMod(), origin = OM ? OM.roll(function () { return rnd(st); }) : 'normal';   // contract v8
    ATTR_KEYS.forEach(function (k) { caps[k] = Math.min(spec99(k) ? 99 : target >= 88 ? 98 : 97, capWithOrigin(look, k, pos, origin)); });
    // the flavour tilts the talents; if the profile does not read as that family, tilt a little harder
    var a = null, first = null, maxE = o.name ? 3.01 : o.quick ? 1.01 : 2.01;
    for (var emph = 1; emph <= maxE; emph += 0.5) {
      var plan = talentPlan(st, pos, fl, spike, emph), cand = solveTalents(plan, caps, pos, target);
      delete cand._g;
      if (!first) first = cand;
      if (archetypeOf(cand, look, pos).id === fl) { a = cand; break; }
    }
    a = a || first;
    fitBudget(a, ATTR_MIN, SHAPE_MAX);
    var nm = o.name || genName(st, surnames);
    var age = o.age || clamp(Math.round(26 + gauss(st) * 3.5 - (target < 60 ? 2 : 0)), 19, 36);
    var p = { id: 'p' + (st.league.nextId++), name: nm.name, first: nm.first, last: nm.last, nickname: nm.nick || null,
      pos: pos, number: 0, age: age, look: look, attrs: a, ovr: shapeOvr(a, pos), archetype: null, potential: null, star: false,
      superstar: false, seed: ri(st, 1, 999999), flavor: fl, yrs: 0, as: 0, rings: 0, origin: origin };
    if (o.superstar) p.superstar = true;
    p.traits = makeTraits(origin, leagueTraitBase(st, p));
    p.attrs = roundOut(a, pos, look, origin, target, p.id + ':' + p.seed, 0, null, way);   // v109: no dice, so the same league comes out of the same seed
    var gap = o.name ? null : gapOf(p.id + ':' + p.seed, pos, fl, target), ga = gap && roundOut(a, pos, look, origin, target, p.id + ':' + p.seed, 0, gap, way);   // v151
    if (ga && ovrFor(ga, pos) >= target) p.attrs = ga;
    p.ovr = ovrFor(p.attrs, pos);
    if (way) {   // v156: his Athleticism and IQ are read from the classic version of him. A forward isn't a better learner because he can pass
      var now = p.attrs; p.attrs = roundOut(a, pos, look, origin, target, p.id + ':' + p.seed); setTools(p); p.attrs = now;
    } else setTools(p);
    setArch(p, pos);
    var LK = LooksMod(); if (LK) LK.deal(p, { keep: !!o.look });
    return p;
  }
  // ---- v109: well-rounded stars. The draft above is a specialist: his family's skills pushed up, everything else paid for it.
  // roundOut turns him into a ballplayer of the same overall. ALLROUND is the usual distance from OVR of each rating for a
  // complete player at the position; his height moves the skills that live near the rim; and every man has his own strong and
  // weak jobs (fixed by his key), so one point guard rebounds and the next one defends. Weak skills come up toward that,
  // strengths give a little back, and one shift lands the whole thing on the same OVR. The better he is, the more complete he
  // is: role players stay specialists, stars mostly aren't, and a few stars still are. The body's ceilings always hold.
  var ALLROUND = {   // layup, dunk, inside, mid, three, ft, dribble, pass, reb, perD, intD, steal, block
    PG: [-4, -16, -19, -6, -9, -7, 1, -1, -24, -11, -32, -13, -38], SG: [-3, -8, -16, -4, -8, -6, -4, -9, -23, -8, -27, -13, -30],
    SF: [-4, -6, -12, -7, -11, -10, -8, -9, -15, -8, -17, -15, -20], PF: [-7, -4, -3, -13, -20, -16, -18, -12, -5, -17, -6, -22, -10],
    C: [-10, -4, 0, -18, -28, -22, -28, -15, 0, -28, 0, -30, 0] };
  var TALL_FX = { dunk: 1, inside: 1.5, reb: 2, intD: 2, block: 2, dribble: -1, three: -0.5 };   // rating points per inch over his position
  var JOB_KEYS = [['layup', 'dunk', 'inside'], ['mid', 'three', 'ft'], ['dribble', 'pass'], ['perD', 'steal'], ['intD', 'block'], ['reb']], JOB_OF = {};
  JOB_KEYS.forEach(function (L, i) { L.forEach(function (k) { JOB_OF[k] = i; }); });
  function fixedBell(key) {   // a number with a spread of 1 that belongs to a key: the same every time, no dice
    var h = strHash(key) >>> 0, r = function () { h = (h + 0x6D2B79F5) >>> 0; var t = Math.imul(h ^ (h >>> 15), h | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return (r() + r() + r() - 1.5) * 2;
  }
  // v151 (Shine: "there's players like Luka who suck at defence but is still clearly a superstar ... add a couple stragglers like that into the
  // generation pool"): a few of the players who can get good keep a real hole in their game, and are that much better at the rest. Same overall.
  // Which hole goes by the family he was drawn from: a defender can't score much, a passer isn't a scorer or doesn't defend, a scorer doesn't defend.
  // Only for new players, dice-free, and nobody is marked: from then on he is his ratings, like everybody
  var GAP_AT = 80, GAP_ODDS = 0.2, GAPS = {
    noD: { perD: -30, steal: -20, intD: -16, block: -10 }, noDbig: { perD: -14, steal: -10, intD: -27, block: -24 },
    noShot: { mid: -24, three: -24, ft: -14, inside: -6, layup: -4, dribble: -4 }, noScore: { layup: -13, dunk: -14, inside: -14, mid: -9, three: -9, perD: -4 } };
  function gapOf(key, pos, fl, target) {
    var u = (strHash(key + ':gap') >>> 0) % 1000 / 1000, C = (ARCH_BY_ID[fl] || {}).core || [], has = function (l) { return l.some(function (k) { return C.indexOf(k) >= 0; }); };
    if (target < GAP_AT || u >= GAP_ODDS) return null;
    if (has(['perD', 'intD', 'steal', 'block'])) return GAPS.noShot;
    if (C.indexOf('pass') >= 0 && u < GAP_ODDS * 0.4) return GAPS.noScore;
    return pos === 'PF' || pos === 'C' ? GAPS.noDbig : GAPS.noD;
  }
  // v156 (Shine: "basketball now is very positionless, many of these wings in college aren't striking me as LeBron, Tatum, Cooper Flagg type
  // players"): the ways a forward plays today. ALLROUND makes every power forward a Duncan or a Garnett: glass, paint, no handle, no three. A
  // new forward is drawn into one of these, or stays the classic one (CLASSIC: the part that does, for those who get good). Each row is
  // ALLROUND for that kind of player: how far under his overall every rating usually sits.
  //   engine  runs the offense at forward size            scorer  makes shots at all three levels, off the dribble
  //   twoway  a creator who also guards                   force   gets downhill and lives at the rim
  //   skill   a big body who shoots, passes and rebounds
  // w: how common at each position. fl: the archetypes he is drawn from. h: his height. wing: his body is judged as a wing's, so being listed
  // at power forward doesn't cap his handle and his three. From then on he is his ratings, like everybody: no tag, role or vote knows about it
  var FORWARDS = {   // layup, dunk, inside, mid, three, ft, dribble, pass, reb, perD, intD, steal, block
    engine: { w: { SF: 1.2, PF: 0.9 }, h: [79, 82], wing: 1, fl: { pointfwd: 3, slasher: 1, iso: 0.6 }, a: [0, -2, -9, -7, -9, -11, -1, 1, -10, -13, -17, -15, -20] },
    scorer: { w: { SF: 1.9, PF: 1.1 }, h: [78, 83], wing: 1, fl: { bucket: 3, iso: 2, maestro: 0.8, heatcheck: 0.8 }, a: [-2, -5, -10, 1, 0, -1, -3, -8, -14, -14, -21, -18, -22] },
    twoway: { w: { SF: 1.6, PF: 1.2 }, h: [79, 82], wing: 1, fl: { twoway: 3, sentinel: 0.8, bucket: 0.8 }, a: [-3, -4, -9, -5, -6, -7, -6, -5, -9, -7, -13, -12, -14] },
    force: { w: { SF: 0.8, PF: 1.1 }, h: [78, 82], wing: 1, fl: { wrecker: 2, slasher: 2, highwire: 1.2 }, a: [0, 1, -3, -12, -16, -15, -6, -8, -6, -13, -12, -16, -14] },
    skill: { w: { SF: 0, PF: 1.3 }, h: [80, 83], fl: { stretch: 2, fulcrum: 1.4, sculptor: 0.8 }, a: [-5, -7, -1, -6, -7, -7, -11, -6, -3, -17, -11, -19, -15] } };
  var CLASSIC = { SF: 0.25, PF: 0.32 }, HANDLE = 7;   // HANDLE: how much tighter the handle of one of these can get than his height says
  function forwardStyle(st, pos, want) {   // want: the player he can become. The better he can get, the more he can do
    if (!CLASSIC[pos] || !chance(st, (1 - CLASSIC[pos]) * clamp((want - 56) / 18, 0.35, 1))) return null;
    return FORWARDS[wpick(st, Object.keys(FORWARDS), function (k) { return FORWARDS[k].w[pos]; })];
  }
  // keep (optional): a rating this far past his body's ceiling is not touched. gap (optional): see above. way (optional): one of FORWARDS
  function roundOut(attrs, pos, look, origin, target, key, keep, gap, way) {
    pos = normPos(pos);
    var A = way ? way.a : ALLROUND[pos], dh = clamp(normLook(look, pos).h - POS_H[pos], -5, 5), much = clamp(0.22 + 0.53 * clamp((target - 64) / 26, 0, 1) + 0.16 * fixedBell(key + 'much'), way ? 0.6 : 0.05, 0.9);
    var b = {}, cap = {}, fixed = {}, job = JOB_KEYS.map(function (L, i) { return fixedBell(key + 'job' + i) * 6; });
    ATTR_KEYS.forEach(function (k, i) {
      var want = target + A[i] + dh * (TALL_FX[k] || 0) + job[JOB_OF[k]] + fixedBell(key + k) * 3, d = want - attrs[k];
      b[k] = attrs[k] + d * (d > 0 || way ? much : much * 0.5);
      if (gap && gap[k]) b[k] = Math.min(attrs[k], want) + gap[k];
      var body = capWithOrigin(look, k, way && way.wing ? 'SF' : pos, origin) + (way && way.wing && k === 'dribble' ? HANDLE : 0);
      cap[k] = Math.max(attrs[k], Math.min(97, body));
      if (keep && attrs[k] >= body + keep) fixed[k] = attrs[k];
    });
    var at = function (x) { var o = {}; ATTR_KEYS.forEach(function (k) { o[k] = fixed[k] || clamp(Math.round(b[k] + x), ATTR_MIN, cap[k]); }); return o; };
    var lo = -45, hi = 45;
    for (var it = 0; it < 16; it++) { var mid = (lo + hi) / 2; if (ovrFor(at(mid), pos) < target) lo = mid; else hi = mid; }
    var a = at(hi);
    fitBudget(a, ATTR_MIN);
    return a;
  }
  // Development / decline that keeps the player's shape (contract v5): growth goes mostly into the skills the player is
  // already good at relative to the body cap (gain ~ fraction x room left), decline takes the athletic skills first with age.
  // The scale lambda is solved so the OVR hits the target; ratings stay within caps and TOTAL_MAX.
  var ATHLETIC = { dunk: 1, perD: 1, steal: 1, block: 1, layup: 0.6, reb: 0.5 };
  // w (v107, optional): how much each rating moves, from the trait that runs it (tools.js pull)
  function developAttrs(attrs, look, pos, target, age, origin, w) {
    var a0 = copy(attrs), caps = {};
    ATTR_KEYS.forEach(function (k) { caps[k] = Math.max(a0[k], capWithOrigin(look, k, pos, origin)); });
    var at = function (lam) {
      var a = {};
      ATTR_KEYS.forEach(function (k) {
        var v = a0[k], c = caps[k], f = clamp((v - GEN_FLOOR) / Math.max(1, c - GEN_FLOOR), 0, 1), d;
        if (lam >= 0) d = lam * (c - v) * (0.55 + 0.45 * f) * (w ? w[k] : 1);
        else d = lam * (v - GEN_FLOOR) * (0.5 + (age >= 30 ? 0.6 : 0.25) * (ATHLETIC[k] || 0)) * 0.5 * (w ? w[k] : 1);
        a[k] = clamp(Math.round(v + d), ATTR_MIN, c);
      });
      return a;
    };
    var cur = ovrFor(a0, pos), lo, hi, it, best = a0;
    if (cur === target) return attrs;
    if (target > cur) { lo = 0; hi = 1; } else { lo = -1; hi = 0; }
    for (it = 0; it < 20; it++) {
      var mid = (lo + hi) / 2, o = ovrFor(at(mid), pos);
      if (o < target) lo = mid; else hi = mid;
    }
    var aLo = at(lo), aHi = at(hi);   // pick the side that lands closest to the target (ties: the higher one)
    best = Math.abs(ovrFor(aLo, pos) - target) < Math.abs(ovrFor(aHi, pos) - target) ? aLo : aHi;
    ATTR_KEYS.forEach(function (k) { attrs[k] = best[k]; });
    fitBudget(attrs, ATTR_MIN, Math.max(TOTAL_MAX, totalAttrs(a0)));   // v109: the budget never takes back what a man already has
    return attrs;
  }

  var COMMON_NUMS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 20, 21, 22, 23, 24, 25, 30, 31, 32, 33, 34, 35, 40, 41, 42, 44, 45, 50, 52, 55, 77];
  function assignNumbers(st, t, reserved) {
    var used = {};
    if (reserved != null) used[reserved] = 1;
    t.roster.forEach(function (p) { if (p.number != null && p._fixedNum && !used[p.number]) { used[p.number] = 1; } else p._needNum = true; });
    var M = HistMod(); if (M) Object.keys(M.taken(t)).forEach(function (n) { used[n] = 1; });   // v159: a retired number. Whoever wears it today keeps it
    t.roster.forEach(function (p) {
      if (!p._needNum) return;
      var n, tries = 0;
      do { n = tries < 30 ? pick(st, COMMON_NUMS) : ri(st, 0, 99); tries++; } while (used[n] && tries < 300);
      used[n] = 1; p.number = n; delete p._needNum;
    });
    t.roster.forEach(function (p) { delete p._fixedNum; delete p._needNum; });
  }
  function fixNumberClash(st, t, myNum) {
    var M = HistMod(), used = M ? M.taken(t) : {};
    t.roster.forEach(function (p) { used[p.number] = (used[p.number] || 0) + 1; });
    t.roster.forEach(function (p) {
      if (p.number === myNum) {
        var n, tries = 0;
        do { n = tries < 30 ? pick(st, COMMON_NUMS) : ri(st, 0, 99); tries++; } while ((used[n] || n === myNum) && tries < 300);
        used[n] = 1; p.number = n;
      }
    });
  }

  function makeCoach(st) {
    var style = pick(st, COACH_STYLES), nm = genName(st, null, COACH_FIRST);
    var femaleish = /^(Vivian|Ruth|Marguerite|Delphine|Rosalind|Bev|Odette|Lucille|Theodora|Glenda|Imelda|Svetlana|Adaeze|Ingrid|Paloma|Ines|Lorraine)$/.test(nm.first);
    var h = ri(st, femaleish ? 66 : 70, femaleish ? 74 : 80);
    var look = { skin: ri(st, 0, 5), hair: pick(st, femaleish ? ['long', 'puffs', 'braids', 'flat', 'afro'] : ['bald', 'flat', 'buzz', 'bald', 'long', 'afro']),
      hairColor: chance(st, 0.45) ? '#e8e4da' : pick(st, HAIR_COLORS.slice(0, 4)), headband: null,
      shoes: '#14122b', heightIn: clamp(h, HEIGHT_MIN, HEIGHT_MAX), weightLb: clamp(Math.round(expWeight(h) + ri(st, -10, 35)), WEIGHT_MIN, WEIGHT_MAX), wingspanIn: clamp(h + ri(st, 1, 6), WS_MIN, WS_MAX),
      beard: !femaleish && chance(st, 0.5) };
    return { name: nm.name, first: nm.first, last: nm.last, look: look, style: style.name, styleId: style.id,
      desc: pick(st, COACH_BIOS) + ' ' + style.desc, rating: clamp(Math.round(74 + gauss(st) * 6), 60, 92), age: ri(st, 38, 68) };
  }
  function coachStyle(t) {
    var id = t && t.coach && t.coach.styleId;
    for (var i = 0; i < COACH_STYLES.length; i++) if (COACH_STYLES[i].id === id) return COACH_STYLES[i];
    return COACH_STYLES[2];
  }

  // ---- the coaching brain (coach.js): roster-driven offensive plan per team. Optional: without it the old logic runs.
  var nodeCoach = null;
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeCoach = require('./coach.js'); } catch (e) { nodeCoach = null; }
  function CoachMod() { return (typeof window !== 'undefined' && window.HR && window.HR.Coach) || nodeCoach; }
  function teamPlan(st, t) {
    var C = CoachMod(); t = t && team(st, t);
    if (!C || !t) return null;
    try { return C.planFor(t, t.id === st.player.teamId ? teamRoster(st, t.id) : t.roster); } catch (e) { if (typeof console !== "undefined") console.warn("coach plan", e); return null; }
  }
  // ---- v24 front office (frontoffice.js): contracts, the cap and aprons, GMs, coach + GM relationships. Optional.
  var nodeFO = null;
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeFO = require('./frontoffice.js'); } catch (e) { nodeFO = null; }
  // v35: dollars, payday, loans and agents (money.js)
  var nodeMoney = null;
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeMoney = require('./money.js'); } catch (e) { nodeMoney = null; }
  function MoneyMod() { return (typeof window !== 'undefined' && window.HR && window.HR.Money) || nodeMoney; }
  var nodeHall = null;   // v37: the Hall of Fame + retired players (hall.js)
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeHall = require('./hall.js'); } catch (e) { nodeHall = null; }
  var nodeCol = null;   // v103: the college game (college.js), where every draft prospect comes from
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeCol = require('./college.js'); } catch (e) { nodeCol = null; }
  function ColMod() { return (typeof window !== 'undefined' && window.HR && window.HR.College) || nodeCol; }
  function HallMod() { return (typeof window !== 'undefined' && window.HR && window.HR.Hall) || nodeHall; }
  var nodeHist = null;   // v159: the league's history, record book and retired numbers (history.js)
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeHist = require('./history.js'); } catch (e) { nodeHist = null; }
  function HistMod() { return (typeof window !== 'undefined' && window.HR && window.HR.History) || nodeHist; }
  function histDo(fn, st, a, b, c, d, e) { var M = HistMod(); if (!M) return null; try { return M[fn](st, a, b, c, d, e); } catch (x) { if (typeof console !== 'undefined') console.warn('history', x); return null; } }
  var nodeStories;
  function StoriesMod() { if (typeof window !== 'undefined') return (window.HR && window.HR.Stories) || null; if (nodeStories === undefined) { try { nodeStories = require('./stories.js'); } catch (e) { nodeStories = null; } } return nodeStories; }
  function story(fn, st, a, b) { var M = StoriesMod(); if (!M) return; try { M[fn](st, a, b); } catch (e) { if (typeof console !== 'undefined') console.warn('stories', e); } }   // v164
  function histCall(fn) { return function (st, a, b) { return histDo(fn, st, a, b); }; }
  function leaveLeague(st, p, t, why) { histDo('left', st, p, t, why); var Hl = HallMod(); if (!Hl) return null; try { return Hl.leave(st, p, t, why); } catch (e) { if (typeof console !== 'undefined') console.warn('hall', e); return null; } }
  function findRetired(st, id) { var Hl = HallMod(); return Hl ? Hl.find(st, id) : null; }
  function hallView(st) { var Hl = HallMod(); return Hl ? Hl.view(st) : null; }
  var nodeLoy = null;   // v117: loyalty (loyalty.js)
  function LoyMod() { if (typeof window !== 'undefined' && window.HR && window.HR.Loyalty) return window.HR.Loyalty; return nodeLoy || (nodeLoy = require('./loyalty.js')); }
  function FOMod() { var F = (typeof window !== 'undefined' && window.HR && window.HR.FO) || nodeFO; return F && F.ensure ? F : null; }
  function planPace(st, t) { var pl = teamPlan(st, t); return pl ? Math.sqrt(pl.pace) : 1; }
  function planFit(st, t) { var pl = teamPlan(st, t), C = CoachMod(); return pl && C ? C.fitBonus(pl) : 0; }
  // UI: a team's offensive identity (scheme, stars, play mix, roles, fit)
  function teamIdentity(st, teamId) { var pl = teamPlan(st, teamId || st.player.teamId); return pl ? pl.view : null; }

  // v109 (Shine: "it's not even like this formula is winning games, so many teams are around the same wins"). A team used to be
  // the plain average of its top eight, so a superstar was worth hardly more than a good starter and, once the cap had spread
  // the talent out, every team won 35 to 47. In real basketball a great player wins many times what a decent one does.
  // Every STAR_T points of OVR multiply what a man brings by e (so a 95 brings about two and a half times what an 85 does), and the best
  // men play the most and decide the most (RATE_W).
  var RATE_W = [0.2, 0.17, 0.15, 0.13, 0.11, 0.09, 0.08, 0.07], STAR_T = 11, RATE_A = 60.6, RATE_B = 0.82;
  function starValue(o) { return STAR_T * Math.exp((o - 75) / STAR_T); }
  function computeRating(t) {
    var o = t.roster.map(skill).sort(function (a, b) { return b - a; }), s = 0, tw = 0;   // v138: the ratings win games. What the games say about him never counts twice
    for (var i = 0; i < RATE_W.length && i < o.length; i++) { s += starValue(o[i]) * RATE_W[i]; tw += RATE_W[i]; }
    // on the classic 60-90 scale
    return clamp(Math.round(RATE_A + RATE_B * s / Math.max(0.01, tw) + ((t.coach ? t.coach.rating : 74) - 74) * 0.12), 50, 95);
  }
  function sortRoster(t) { t.roster.sort(function (a, b) { return b.ovr - a.ovr || (b.superstar - a.superstar); }); }
  function starFlags(list) { // list sorted desc; top 1 always, #2 if within 8
    list.forEach(function (p, i) { p.star = i === 0 || (i === 1 && p.ovr >= list[0].ovr - 8); });
  }
  function refreshTeam(t) {
    sortRoster(t);
    starFlags(t.roster);
    t.rating = computeRating(t);
  }

  // v9.4 official rosters: every new career gets the same league (teams, players, coaches, careers). The league is
  // built from this fixed seed; the career's own seed is put back afterwards, so games and seasons still play out
  // differently. Changing anything the league builder draws from (genPlayer, names, looks...) changes the rosters.
  var LEAGUE_SEED = 20261213;
  function makeLeague(st) {
    var careerRng = st.rng;
    st.rng = LEAGUE_SEED;
    st._officialBuild = true;
    st.league = { teams: [], nextId: 1, _names: null };
    st.league._names = buildNameSet(st);
    var n = TEAM_DEFS.length, strengths = [];
    for (var i = 0; i < n; i++) strengths.push(57.5 + i * (27 / (n - 1)) + gauss(st) * 0.6);
    shuffle(st, strengths);
    var teams = TEAM_DEFS.map(function (d, i) {
      return { id: d[2].toLowerCase(), city: d[0], name: d[1], abbr: d[6] || d[2], primary: d[3], secondary: d[4], emblem: d[5],
        rating: 70, w: 0, l: 0, coach: null, roster: [], _T: strengths[i], conf: confOf(d[2].toLowerCase()) };
    });
    // your team: weak-to-middling (around the 7th weakest)
    var sorted = teams.slice().sort(function (a, b) { return a._T - b._T; }), mine = null;
    teams.forEach(function (t) { if (t.id === START_TEAM) mine = t; });
    var target = sorted[ri(st, 5, 8)], tmp = mine._T; mine._T = target._T; target._T = tmp;
    st.league.teams = teams;
    teams.forEach(function (t) { t.coach = makeCoach(st); });
    // superstars: the 10 strongest teams get one each, 5 more spread around (never your team)
    var byT = teams.slice().sort(function (a, b) { return b._T - a._T; });
    var stars = shuffle(st, SUPERSTARS.slice()), assign = {};
    for (i = 0; i < 10; i++) (assign[byT[i].id] = assign[byT[i].id] || []).push(stars[i]);
    for (i = 10; i < stars.length; i++) {
      var cand = byT.slice(0, 24).filter(function (t) { return t.id !== START_TEAM && (assign[t.id] || []).length < 2 &&
        !(assign[t.id] || []).some(function (s) { return s.pos === stars[i].pos; }); });
      var tt = pick(st, cand);
      (assign[tt.id] = assign[tt.id] || []).push(stars[i]);
    }
    var STARTER_OFF = [9, 5, 3, 1, -1], BENCH_OFF = [-4, -6, -7, -9, -10, -12, -13, -15, -16, -18, -19];
    teams.forEach(function (t) {
      var T = t._T, size = ri(st, 12, 16), sn = {}, sup = assign[t.id] || [];
      sup.forEach(function (s) {
        var look = randomLook(st, s.pos, { heightIn: s.h, weightLb: s.w, wingspanIn: s.ws });
        if (s.look) for (var lk in s.look) look[lk] = s.look[lk];   // v9.4: signature look
        var p = genPlayer(st, { pos: s.pos, ovr: s.ovr, flavor: s.flavor, spike: s.spike, look: look, age: s.age, superstar: true,
          name: { first: s.first, last: s.last, name: s.first + ' ' + s.last, nick: s.nick } }, sn);
        sn[s.last] = 1;
        p.superstar = true; p.number = s.num; p._fixedNum = true;
        t.roster.push(p);
      });
      var taken = sup.map(function (s) { return s.pos; });
      var startPos = shuffle(st, POSITIONS.filter(function (p) { return taken.indexOf(p) < 0; }));
      startPos.forEach(function (pos, j) {
        t.roster.push(genPlayer(st, { pos: pos, ovr: Math.round(T + STARTER_OFF[sup.length + j] + gauss(st) * 1.5), maxOvr: NON_SUPER_MAX }, sn));
      });
      var benchPos = shuffle(st, POSITIONS.slice()).concat(shuffle(st, POSITIONS.slice()), shuffle(st, ['PG', 'SG', 'SF', 'PF', 'C', 'SF', 'PF']));
      for (var b = 0; t.roster.length < size; b++) {
        t.roster.push(genPlayer(st, { pos: benchPos[b], ovr: Math.round(T + BENCH_OFF[Math.min(b, BENCH_OFF.length - 1)] + gauss(st) * 2), maxOvr: NON_SUPER_MAX }, sn));
      }
      assignNumbers(st, t, null);
      refreshTeam(t);
      delete t._T;
    });
    seedHistory(st);
    st.nickModel = NICK_MODEL;
    refreshSuperstars(st, false);
    seedCareers(st);   // contract v9: the top 25 arrive with a career behind them
    st.statModel = STAT_MODEL;
    var FOm = FOMod();
    if (FOm) FOm.ensure(st);   // v24: GMs, budgets and contracts, still on the official seed (after every roster draw)
    applyHighFlyers(st);       // v61.4: after every draw, so the league is otherwise exactly the one it always was
    levelStars(st); refreshSuperstars(st, false);
    delete st._officialBuild;
    if (st.player) claimName(st, st.player.name);
    st.rng = careerRng;
    return st.league;
  }

  // league top-N by OVR are superstars; hand-written stars keep their names. Newly promoted players earn a nickname
  // (contract v7: from their first or last name, whichever is cooler, or from an elite skill).
  // ------------------------------------------------------------------ v61.4 high-flyer guards (Shine)
  // "Change it accordingly, don't make the whole league bouncy now, this is just a realistic revamp": the league keeps
  // the height rule that holds most guards' dunk in the 70s, except for a handful of genuinely athletic slasher guards
  // (6'1"+, fast, a real finisher with some bounce already, and a slasher's or scorer's game). They get the high-flyer
  // dunk their frame allows: the top two a Ja/Ant tier, the next few a step below. Only their Dunk moves (a point or
  // two off elsewhere if it passes the attribute budget). No dice are rolled. Runs at league creation and once on
  // older saves (st.hfModel).
  var HF_MODEL = 1, HF_FLAVORS = { slasher: 1, ankles: 1, bucket: 1, iso: 1, twoway: 1, highwire: 1 }, HF_TIERS = [94, 94, 89, 89, 85, 85];
  function applyHighFlyers(st) {
    var me = st.player, list = [];
    (st.league && st.league.teams || []).forEach(function (t) { (t.roster || []).forEach(function (p) {
      if (!p || !p.attrs || (p.pos !== 'PG' && p.pos !== 'SG') || p.isMe || (me && p.id === me.id) || !HF_FLAVORS[p.flavor]) return;
      var a = p.attrs, h = (p.look && p.look.heightIn) || 75, spd = physicals(p.look, a, p.pos).speed;
      if (h < 73 || spd < 80 || a.layup < 82 || a.dunk < 65) return;
      list.push({ p: p, t: t, s: spd * 0.45 + a.layup * 0.35 + a.dunk * 0.35 + (((p.look && p.look.wingspanIn) || h + APE_DEF) - h) * 0.8 });
    }); });
    list.sort(function (x, y) { return y.s - x.s || (String(x.p.id) < String(y.p.id) ? -1 : 1); });
    var touched = [];
    list.slice(0, HF_TIERS.length).forEach(function (x, i) {
      var p = x.p, want = Math.min(HF_TIERS[i], buildCap(p.look, 'dunk'));
      if (p.attrs.dunk >= want) return;
      p.attrs.dunk = want;
      fitBudget(p.attrs, function (k) { return k === 'dunk' ? want : ATTR_MIN; });
      setOvr(p, ovrFor(p.attrs, p.pos)); p.highFlyer = true;
      setArch(p, p.pos);
      if (touched.indexOf(x.t) < 0) touched.push(x.t);
    });
    touched.forEach(function (t) { refreshTeam(t); });
    if (touched.length) refreshSuperstars(st, false);
    st.hfModel = HF_MODEL;
  }
  // v62 (Shine: "i dont want all these changes to work for this season and 3 seasons in and everyones just retarded"):
  // the league keeps its handful of high-flyer guards for good. Each summer, once the draft and development are done,
  // any open high-flyer slot (one who has aged out of the bounce, left the league, or never existed) goes to the most
  // athletic guard who now meets the same rule as above (6'1"+, fast, a real finisher, a slasher's or scorer's game),
  // 27 or younger. He takes the open tier (the fliers still in the air keep theirs, best first). Nobody already a high-flyer is touched again:
  // age takes his bounce the normal way. No dice are rolled.
  var HF_ACTIVE = 80, HF_MAX_AGE = 27;
  function seasonHighFlyers(st) {
    var me = st.player, list = [], fly = [];
    (st.league && st.league.teams || []).forEach(function (t) { (t.roster || []).forEach(function (p) {
      if (!p || !p.attrs || p.isMe || (me && p.id === me.id)) return;
      if (p.highFlyer) { if (p.attrs.dunk >= HF_ACTIVE) fly.push(p.attrs.dunk); return; }
      if ((p.pos !== 'PG' && p.pos !== 'SG') || !HF_FLAVORS[p.flavor] || (p.age || 25) > HF_MAX_AGE) return;
      var a = p.attrs, h = (p.look && p.look.heightIn) || 75, spd = physicals(p.look, a, p.pos).speed;
      if (h < 73 || spd < 80 || a.layup < 82 || a.dunk < 65) return;
      list.push({ p: p, t: t, s: spd * 0.45 + a.layup * 0.35 + a.dunk * 0.35 + (((p.look && p.look.wingspanIn) || h + APE_DEF) - h) * 0.8 });
    }); });
    var free;
    fly.sort(function (a, b) { return b - a; });
    // a flier whose dunk is still at a tier keeps it; the tiers nobody holds are the open ones
    free = HF_TIERS.slice(); fly.forEach(function (d) { if (!free.length) return; var j = 0; while (j < free.length - 1 && free[j] > d + 2) j++; free.splice(j, 1); });
    if (!free.length || !list.length) return [];
    list.sort(function (x, y) { return y.s - x.s || (String(x.p.id) < String(y.p.id) ? -1 : 1); });
    var touched = [], made = [];
    list.some(function (x) {
      if (!free.length) return true;
      var p = x.p, want = Math.min(free[0], buildCap(p.look, 'dunk')), was = copy(p.attrs), o = ovrFor(was, p.pos);
      if (p.attrs.dunk >= want) { p.highFlyer = true; free.shift(); return false; }
      p.attrs.dunk = want;
      fitBudget(p.attrs, function (k) { return k === 'dunk' ? want : ATTR_MIN; });
      if (ovrFor(p.attrs, p.pos) < o) { p.attrs = was; return false; }   // v88 the bounce never makes him a worse player: the next guard gets the slot
      p.highFlyer = true; free.shift();
      setOvr(p, ovrFor(p.attrs, p.pos));
      setArch(p, p.pos); made.push(p);
      if (touched.indexOf(x.t) < 0) touched.push(x.t);
    });
    touched.forEach(function (t) { refreshTeam(t); });
    return made;
  }
  // v139 (Shine: "I generated 10 seasons and the top 5 ovrs are all pgs"): the league opens with its stars spread over the
  // positions. The best man at each of the five positions, the second best and so on down to the LEVEL_N-th are brought
  // most of the way to what the five of them average, and never further than LEVEL_MAX points. Before, three young point
  // guards were made better than everybody else on day one, and since nobody loses a point before 32 they stayed there for
  // ten years. After that the draft classes keep it even (college.js posPull). His shape stays, no dice are rolled. Runs
  // when a league is made, and once on an older save that needs it (upgradeStarModel). A player somebody made or edited by hand is counted, not touched.
  // posStars: how much star there is at each position, points over POS_AT added up (32 and older count half: they are on their
  // way out). posLack turns it into a weight: 1 is the average, up to 4 for a position nobody is good at, 0.2 for a crowded one
  var POS_AT = 84, POS_SOFT = 14, LACK_UP = 0.3;
  function posStars(st) {
    var s = [0, 0, 0, 0, 0];
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) {
      var i = POSITIONS.indexOf(p.pos), v = Math.max(skill(p), p.age <= 25 && p.pot || 0) - POS_AT; if (i >= 0 && v > 0) s[i] += v * (p.age >= 32 ? 0.5 : 1);
    }); });
    return s;
  }
  function posLack(s) { var m = mean(s); return s.map(function (v) { return clamp(Math.exp((m - v) / POS_SOFT), 0.2, 4); }); }
  // The same balance in the summer's growing: next to a crowd of great point guards a good center has more room to become
  // somebody. A man of 29 or younger who is good already (82+) now and then finds an extra point when his position is
  // short of stars, and at a crowded one the last steps up (from 86) come less often. Nobody ever loses anything by it.
  function lackGrowth(st, p, ob, d) {
    if (p.age > 29 || ob < 82) return d;
    var L = st.league, k = st.season + ':' + st.phase; if (!L.lack || L.lack.k !== k) L.lack = { k: k, w: posLack(posStars(st)).map(function (v) { return Math.round(v * 100) / 100; }) };
    var w = L.lack.w[POSITIONS.indexOf(p.pos)] || 1;
    if (w > 1) return d + (ob < 95 && chance(st, Math.min(0.6, LACK_UP * (w - 1))) ? 1 : 0);
    return d > 0 && ob + d > 86 ? Math.max(Math.min(d, 86 - ob), chanceRound(st, d * w), 0) : d;
  }
  var STAR_MODEL = 1, LEVEL_YOUNG = 0.5, LEVEL_N = 4, LEVEL_PULL = 0.85, LEVEL_MAX = 3;
  function levelStars(st, crowded) {   // crowded: the position with too many of the best (older saves): it comes down, the others only go up
    var by = POSITIONS.map(function () { return []; }), hit = {};
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { var i = POSITIONS.indexOf(p.pos); if (i >= 0 && p.attrs && !p.isMe) by[i].push({ p: p, t: t, o: skill(p) + Math.max(0, 26 - p.age) * LEVEL_YOUNG }); }); });   // a star of 22 still has some growing to do
    by.forEach(function (l) { l.sort(function (a, b) { return b.o - a.o || (String(a.p.id) < String(b.p.id) ? -1 : 1); }); });
    for (var k = 0; k < LEVEL_N; k++) {
      if (by.some(function (l) { return !l[k]; })) break;
      var par = mean(by.map(function (l) { return l[k].o; }));
      by.forEach(function (l) {
        var x = l[k], p = x.p, d = clamp(Math.round((par - x.o) * LEVEL_PULL), -LEVEL_MAX, LEVEL_MAX); if (!d || p._cm || p.cmCaps || (crowded && (d < 0) !== (p.pos === crowded))) return;
        developAttrs(p.attrs, p.look, p.pos, skill(p) + d, Math.min(27, p.age), p.origin);
        setOvr(p, ovrFor(p.attrs, p.pos)); if (p.pot && p.pot < skill(p)) p.pot = skill(p);
        setArch(p, p.pos, p.archetype && p.archetype.id); hit[x.t.id] = x.t;
      });
    }
    Object.keys(hit).forEach(function (id) { refreshTeam(hit[id]); });
    st.starModel = STAR_MODEL;
  }
  // a league that is under way is only touched when one position holds three or more of its five best players
  function upgradeStarModel(st) {
    var n = {}, all = []; st.league.teams.forEach(function (t) { all = all.concat(t.roster); });
    all.sort(function (a, b) { return b.ovr - a.ovr; }).slice(0, 5).forEach(function (p) { n[p.pos] = (n[p.pos] || 0) + 1; });
    var k = POSITIONS.filter(function (q) { return n[q] >= 3; })[0];
    if (k) { levelStars(st, k); refreshSuperstars(st, false); addNews(st, 'AROUND THE LEAGUE: Most of the best players were ' + k + 's. The stars at the other positions have closed the gap'); }
    st.starModel = STAR_MODEL;
  }
  // v150 (Shine: "revert it"): v149 made some players pass-first or defensive stars. Whoever it touched is a rounded player again, at
  // the same overall and the same potential; one the commissioner has shaped by hand keeps his ratings
  function dropWays(st) {
    var F = st.fo || {}, hit = {}, list = (F.pool || []).concat(F.adds || []).map(function (p) { return { p: p }; });
    st.league.teams.forEach(function (t) { (t.roster || []).forEach(function (p) { list.push({ p: p, t: t }); }); });
    list.forEach(function (x) {
      var p = x.p; if (!p || !p.way) return;
      delete p.way; if (p.isMe || p._cm || p.cmCaps || !p.attrs) return;
      var sk = skill(p), key = p.id + ':' + p.seed, top = p.potB || p.pot || sk, a = roundOut(p.attrs, p.pos, p.look, p.origin, sk, key), pk = p.peak && roundOut(p.peak, p.pos, p.look, p.origin, top, key);
      if (ovrFor(a, p.pos) !== sk) return;
      p.attrs = a; if (pk && ovrFor(pk, p.pos) >= ovrFor(p.peak, p.pos)) p.peak = pk;
      setOvr(p, sk); setArch(p, p.pos, null); if (x.t) hit[x.t.id] = x.t;
    });
    Object.keys(hit).forEach(function (id) { refreshTeam(hit[id]); });
    if (st.news) st.news = st.news.filter(function (n) { return !/Not every star has to score/.test(n && n.text || ''); });
    delete st.wayModel;
  }
  function refreshSuperstars(st, announce) {
    var all = [];
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { all.push({ p: p, t: t }); }); });
    all.sort(function (a, b) { return b.p.ovr - a.p.ovr; });
    var used = usedNicks(st), tops = null;
    all.forEach(function (x, i) {
      var was = x.p.superstar;
      x.p.superstar = i < N_SUPER;
      if (x.p.superstar && !x.p.nickname) { tops = tops || specTops(st); giveNickname(x, used, tops); }
      else if (!x.p.nickname) {   // a true specialist earns a skill nickname even outside the top 15
        tops = tops || specTops(st);
        if (isSpecialist(x.p, tops) && giveNickname(x, used, tops, true) && announce)
          addNews(st, 'SPECIALIST: ' + x.p.name + ' (' + x.t.abbr + ') is now known as \'' + x.p.nickname + '\' for elite ' + nickWhy(x.p).replace(/^Earned for elite /, ''));
      }
      if (announce && x.p.superstar && !was) addNews(st, humble(x.p) ? 'NOBODY SAW IT COMING: ' + x.p.name + (x.p.nickname ? " '" + x.p.nickname + "'" : '') + ' (' + x.t.abbr + ', OVR ' + x.p.ovr + '), ' + humble(x.p) + ', joins the league\'s elite' : 'RISING STAR: ' + x.p.name + (x.p.nickname ? " '" + x.p.nickname + "'" : '') + ' (' + x.t.abbr + ', OVR ' + x.p.ovr + ') joins the league\'s elite');
    });
    checkMyNickname(st, announce);
  }

  // ------------------------------------------------------------------ Nicknames, All-Stars, titles, franchise legends (contract v7)
  var nodeNick = null;
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeNick = require('./nicknames.js'); } catch (e) { nodeNick = null; }
  function NickMod() { return (typeof window !== 'undefined' && window.HR && window.HR.Nick) || nodeNick; }
  var NICK_MODEL = 1, SPEC_MIN = 93, SPEC_TOP = 3, ALL_STARS = 24, ROTATION_N = 9;
  var LEGEND_RULE = { years: 20, asWithRing: 12, ringWithAs: 1, asOnly: 14, rings: 2 };
  var HAND_NICK = {}; SUPERSTARS.forEach(function (s) { HAND_NICK[s.nick] = 1; });
  var OLD_POOL = {}; NICKNAMES.forEach(function (n) { OLD_POOL[n] = 1; });
  function everyone(st) { // league players + you
    var all = [];
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { all.push({ p: p, t: t }); }); });
    if (st.player) all.push({ p: st.player, t: myTeam(st), me: true });
    return all;
  }
  function usedNicks(st) {
    var u = {};
    everyone(st).forEach(function (x) { if (x.p.nickname) u[x.p.nickname.toLowerCase()] = 1; if (x.p.prevNick) u[x.p.prevNick.toLowerCase()] = 1; });
    return u;
  }
  // the 3rd best value at each skill across the league (you included): a specialist must be at least this good
  function specTops(st) {
    var vals = {}, o = {};
    ATTR_KEYS.forEach(function (k) { vals[k] = []; });
    everyone(st).forEach(function (x) { var a = x.p.attrs || {}; ATTR_KEYS.forEach(function (k) { vals[k].push(+a[k] || 0); }); });
    ATTR_KEYS.forEach(function (k) { vals[k].sort(function (a, b) { return b - a; }); o[k] = vals[k][SPEC_TOP - 1] || 99; });
    return o;
  }
  function isSpecialist(p, tops) { var a = p.attrs || {}; return ATTR_KEYS.some(function (k) { return (+a[k] || 0) >= SPEC_MIN && (+a[k] || 0) >= tops[k]; }); }
  function nameParts(x) {
    if (!x.me) return { first: x.p.first, last: x.p.last };
    var parts = String(x.p.name || '').trim().split(/\s+/);
    return { first: parts[0], last: parts.length > 1 ? parts[parts.length - 1] : '' };
  }
  function lookup(map, n) {
    if (!map || !n) return null;
    if (map[n]) return map[n];
    var lo = String(n).toLowerCase();
    for (var k in map) if (k.toLowerCase() === lo) return map[k];
    return null;
  }
  // Every nickname a player could get, best first. Name nicknames score their coolness (1-10). A true specialist
  // (93+ at one skill AND top 3 in the league at it) scores 7 at 93 up to 11.2 at 99, so the more extreme the skill,
  // the more surely the skill nickname wins; ties go to the skill, then to the last name.
  function nickCandidates(x, used, tops) {
    var N = NickMod(), out = [], np = nameParts(x), a = x.p.attrs || {};
    if (!N) return out;
    var f = lookup(N.FIRST, np.first), l = lookup(N.LAST, np.last);
    if (f) out.push({ nick: f[0], score: f[1], src: 'first' });
    if (l) out.push({ nick: l[0], score: l[1] + 0.01, src: 'last' });
    ATTR_KEYS.forEach(function (k) {
      var v = +a[k] || 0, pool = N.SPEC[k] || [];
      if (v < SPEC_MIN || v < tops[k] || !pool.length) return;
      var i0 = strHash((x.p.id || x.p.name) + ':' + k) % pool.length;
      for (var j = 0; j < pool.length; j++) {
        var nm = pool[(i0 + j) % pool.length];
        if (!used[nm.toLowerCase()]) { out.push({ nick: nm, score: 7 + (v - SPEC_MIN) * 0.7 + 0.02, src: 'spec', key: k, value: v }); break; }
      }
    });
    return out.filter(function (c) { return !used[c.nick.toLowerCase()]; }).sort(function (p, q) { return q.score - p.score; });
  }
  function giveNickname(x, used, tops, specOnly) {
    var c = nickCandidates(x, used, tops).filter(function (q) { return !specOnly || q.src === 'spec'; })[0];
    if (!c && specOnly) return null;
    if (!c) {
      var free = NICKNAMES.filter(function (n) { return !used[n.toLowerCase()]; });
      if (!free.length) return null;
      c = { nick: free[strHash(x.p.id || x.p.name) % free.length], src: 'pool' };
    }
    x.p.nickname = c.nick; x.p.nickSrc = c.src === 'spec' ? 'spec:' + c.key : c.src;
    used[c.nick.toLowerCase()] = 1;
    return c;
  }
  // where a nickname came from, in words (for cards)
  function nickWhy(p, isMe) {
    if (!p || !p.nickname) return '';
    var src = p.nickSrc || (HAND_NICK[p.nickname] ? 'hand' : ''), N = NickMod(), he = isMe ? 'your' : 'his';
    if (src === 'legend') return 'Franchise legend' + (p.legendOf ? ' of the ' + (LEGEND_TEAM_NAME[p.legendOf] || p.legendOf.toUpperCase()) : '');
    if (src === 'first') return 'From ' + he + ' first name';
    if (src === 'last') return 'From ' + he + ' last name';
    if (/^spec:/.test(src)) { var k = src.slice(5); return 'Earned for elite ' + ((N && N.SPEC_LABEL[k]) || ATTR_LABELS[k] || k); }
    if (src === 'hand') return 'Known league-wide before your rookie year';
    return 'Fan favourite';
  }
  var LEGEND_TEAM_NAME = {}; TEAM_DEFS.forEach(function (d) { LEGEND_TEAM_NAME[d[2].toLowerCase()] = d[1]; });
  // YOU earn a nickname the first time you rank in the league's top 15. Returns the new nickname (or null).
  function checkMyNickname(st, announce) {
    var p = st.player;
    if (!p || !st.league || p.nickname) return null;
    var tops = specTops(st), top15 = ovr(p) >= superCut(st);
    if (!top15 && !isSpecialist(p, tops)) return null;
    var c = giveNickname({ p: p, me: true }, usedNicks(st), tops, !top15);
    if (!c) return null;
    if (announce !== false) addNews(st, 'NICKNAME: ' + (top15 ? 'You crack the league\'s top 15' : 'Nobody in the league does it better') + ' and the fans have a name for you: \'' + p.nickname + '\' (' + nickWhy(p, true).toLowerCase() + ')');
    return p.nickname;
  }
  // Players that exist when a league is made already have some history: years with their team, All-Star picks.
  function seedHistory(st) {
    st.league.teams.forEach(function (t) {
      t.titles = t.titles || [];
      t.roster.forEach(function (p) {
        var maxY = Math.max(0, p.age - 20);
        p.yrs = Math.floor(maxY * Math.pow(rnd(st), 1.4));
        var prime = Math.max(0, Math.min(p.yrs, p.age - 22)), q = clamp((p.ovr - 80) / 12, 0, 0.85);
        p.as = Math.round(prime * q);
        p.rings = 0;
      });
    });
    st.league.champions = st.league.champions || [];
    var HlS = HallMod(); if (HlS) { try { HlS.ensure(st); } catch (eH) { /* the hall seeds itself later */ } }   // v37: past MVPs + All-League picks
  }
  function myHonors(st, teamId) {
    var p = st.player, ss = (p.career && p.career.seasons) || [], tid = teamId || p.teamId, o = { yrs: 0, as: 0, rings: 0, asAll: 0, ringsAll: 0, seasons: 0 };
    ss.forEach(function (s) {
      var done = s.result && s.result !== 'In progress', asx = (s.awards || []).indexOf('All-Star') >= 0, ring = s.result === 'Champions';
      if (asx) o.asAll++; if (ring) o.ringsAll++; if (done) o.seasons++;
      if (s.teamId === tid) { if (done) o.yrs++; if (asx) o.as++; if (ring) o.rings++; }
    });
    return o;
  }
  function legendQualifies(yrs, as, rings) {
    var R = LEGEND_RULE;
    return yrs >= R.years && ((as >= R.asWithRing && rings >= R.ringWithAs) || as >= R.asOnly || rings >= R.rings);
  }
  function resumeQualifies(as, rings) { var R = LEGEND_RULE; return (as >= R.asWithRing && rings >= R.ringWithAs) || as >= R.asOnly || rings >= R.rings; }
  // a veteran whose résumé already qualifies stays on for a last ride until the 20th season
  function legendChase(p) { return !p.legendOf && (p.yrs || 0) >= 17 && (p.yrs || 0) < LEGEND_RULE.years && resumeQualifies(p.as || 0, p.rings || 0); }
  // end of every season: champion's banner + rings, a year of tenure for everyone, then crown any new franchise legends
  function recordHistory(st) {
    var L = st.league;
    if (L.histSeason === st.season) return;
    L.histSeason = st.season;
    L.champions = L.champions || [];
    var b = st.playoff && st.playoff.bracket, champ = b && b.champion;
    if (champ) {
      var ct = team(st, champ);
      L.champions.push({ season: st.season, teamId: champ });
      ct.titles = ct.titles || []; ct.titles.push(st.season);
      sortRoster(ct);   // a title counts for the rotation (the top 9), not the end of the bench
      ct.roster.slice(0, ROTATION_N).forEach(function (q) { q.rings = (q.rings || 0) + 1; heart(st, q, HEART.ring); });
      var mine = !st.commish && st.player.teamId === champ;
      if (mine) heart(st, st.player, HEART.ring);
      var fm = finalsMVP(st, b, ct);   // v75
      if (fm) {
        L.champions[L.champions.length - 1].fmvp = [fm.id, fm.p.name];
        heart(st, fm.p, HEART.fmvp);
        if (fm.id === 'me') {
          var e = curEntry(st); e.awards = e.awards || []; e.awards.push('Finals MVP');
          if (st.awards && st.awards !== e.awards) st.awards.push('Finals MVP');
          fm.p.fame = clamp((fm.p.fame || 0) + 6, 0, 100);
          addNews(st, 'FINALS MVP: ' + fm.p.name + ' is the Finals MVP! (' + fm.a.pts.toFixed(1) + ' ppg in the Finals)');
        } else {
          fm.p.fmvp = (fm.p.fmvp || 0) + 1;
          addNews(st, 'FINALS MVP: ' + fm.p.name + ' of the ' + ct.name + ' (' + fm.a.pts.toFixed(1) + ' ppg in the Finals)');
        }
      }
    }
    // v75: losing wears on everybody in the locker room: a missed playoffs, and again for a bad team
    var made = {}, any = false;
    (b && b.r1 ? b.r1.reduce(function (o, m) { o.push(m.a, m.b); return o; }, []) : (st.playoff && st.playoff.seeds) || []).forEach(function (id) { made[id] = 1; any = true; });
    L.teams.forEach(function (t) {
      var gp = (t.w || 0) + (t.l || 0), d = (any && !made[t.id] ? HEART.miss : 0) + (gp && t.w / gp < BAD_TEAM ? HEART.bad : 0);
      if (!d) return;
      t.roster.forEach(function (q) { heart(st, q, d); });
      if (!st.commish && st.player.teamId === t.id) heart(st, st.player, d);
    });
    L.teams.forEach(function (t) { t.roster.forEach(function (q) { q.yrs = (q.yrs || 0) + 1; }); });
    checkLegends(st);
    histDo('close', st);   // v159
    story('season', st);   // v164
  }
  // v75: the Finals MVP is the champion's best player over the Finals (the box scores of those games; a save from before
  // box scores falls back to his whole playoff run). You are in the running like anybody else on the roster.
  function finalsMVP(st, b, ct) {
    var f = b && b.final; if (!f || !ct) return null;
    var opp = f.a === ct.id ? f.b : f.a, rows = [];
    function add(id, p, games, run) {
      var L = games.reduce(addLine, zline());
      var old = !L[0]; if (old && run && run[0]) L = run;
      if (L[0] && L[SI.pts] != null) rows.push({ id: id, p: p, g: L[0], a: avgOf(L), old: old });
    }
    ct.roster.forEach(function (q) {
      add(q.id, q, (q.gl || []).filter(function (g) { return g[0] === st.season && g[1] && g[2] === opp; }).map(function (g) { return g.slice(7); }),
        q.sx && q.sx.s === st.season ? q.sx.p : null);
    });
    if (!st.commish && st.player.teamId === ct.id) {
      var me = st.player;
      add('me', me, (st.gameLog || []).filter(function (g) { return g.s === st.season && g.po && g.opp === opp && g.line && g.line[0]; }).slice(-GAME_LOG_N).map(function (g) { return g.line; }),
        me.sx && me.sx.s === st.season ? me.sx.p : null);
    }
    if (rows.some(function (r) { return !r.old; })) rows = rows.filter(function (r) { return !r.old; });   // v164: a man who sat the Finals out isn't judged on the rounds before
    var most = rows.reduce(function (m, r) { return Math.max(m, r.g); }, 0);
    rows = rows.filter(function (r) { return r.g * 2 >= most; });
    rows.forEach(function (r) { r.score = statImpact(r.a); });
    return rankAward(rows, 'score')[0] || null;
  }
  function legendRecord(st, t, x, h) {
    var p = x.p;
    return { pid: x.me ? 'me' : p.id, isMe: !!x.me, name: p.name, nick: legendTitleFor(t), season: st.season, yrs: h.yrs, as: h.as, rings: h.rings,
      pos: x.me ? p.position : p.pos, number: p.number, look: copy(p.look || {}), retired: null };
  }
  function legendTitleFor(t) { var N = NickMod(); return N ? N.legendTitle(t.name) : 'The ' + String(t.name).replace(/s$/, ''); }
  function checkLegends(st) {
    var crowned = [];
    st.league.teams.forEach(function (t) {
      if (t.legend) return;
      var cands = [];
      t.roster.forEach(function (q) { if (!q.legendOf && legendQualifies(q.yrs || 0, q.as || 0, q.rings || 0)) cands.push({ x: { p: q, t: t }, h: { yrs: q.yrs, as: q.as, rings: q.rings } }); });
      if (st.player && !st.player.legendOf) {
        var h = myHonors(st, t.id);
        if (legendQualifies(h.yrs, h.as, h.rings)) cands.push({ x: { p: st.player, t: t, me: true }, h: h });
      }
      if (!cands.length) return;
      cands.sort(function (a, b) { return (b.h.as + b.h.rings * 3) - (a.h.as + a.h.rings * 3) || (b.x.me ? 1 : 0) - (a.x.me ? 1 : 0); });
      var c = cands[0], p = c.x.p;
      t.legend = legendRecord(st, t, c.x, c.h);
      if (p.nickname && p.nickname !== t.legend.nick) p.prevNick = p.nickname;
      p.nickname = t.legend.nick; p.nickSrc = 'legend'; p.legendOf = t.id; p.legendSeason = st.season;
      var res = c.h.yrs + ' seasons, ' + c.h.as + 'x All-Star, ' + c.h.rings + ' title' + (c.h.rings === 1 ? '' : 's');
      if (c.x.me) {
        p.fame = clamp((p.fame || 0) + 12, 0, 100); var MnL = MoneyMod(); if (MnL) MnL.award(st, 'Franchise Legend');
        addNews(st, 'FRANCHISE LEGEND! The ' + teamName(t) + ' crown YOU forever: ' + p.name + " '" + t.legend.nick + "' (" + res + ')');
      } else addNews(st, 'FRANCHISE LEGEND: ' + p.name + " is forever '" + t.legend.nick + "' in " + t.city + ' (' + res + ')');
      crowned.push({ team: t, legend: t.legend });
    });
    return crowned;
  }
  function teamHistory(st, teamId) {
    var t = team(st, teamId || st.player.teamId);
    if (!t) return null;
    var watch = null, best = -1;
    t.roster.forEach(function (q) {
      if (q.legendOf || (q.yrs || 0) < 6) return;
      var sc = (q.yrs || 0) * 0.3 + (q.as || 0) + (q.rings || 0) * 3;
      if (sc > best) { best = sc; watch = { name: q.name, id: q.id, nick: q.nickname || null, yrs: q.yrs || 0, as: q.as || 0, rings: q.rings || 0, isMe: false }; }
    });
    if (!st.commish && st.player.teamId === t.id && !st.player.legendOf) {
      var h = myHonors(st, t.id), sc = h.yrs * 0.3 + h.as + h.rings * 3;
      if (h.yrs >= 1 && sc >= best) watch = { name: st.player.name, id: 'me', nick: st.player.nickname || null, yrs: h.yrs, as: h.as, rings: h.rings, isMe: true };
    }
    return { titles: (t.titles || []).slice(), legend: t.legend ? copy(t.legend) : null, legendTitle: legendTitleFor(t), watch: t.legend ? null : watch, rule: copy(LEGEND_RULE) };
  }
  function leagueHistory(st) {
    var L = st.league;
    return { champions: (L.champions || []).map(function (c) { var t = team(st, c.teamId); return { season: c.season, team: t }; }).reverse(),
      legends: L.teams.filter(function (t) { return t.legend; }).map(function (t) { return { team: t, legend: copy(t.legend) }; })
        .sort(function (a, b) { return a.legend.season - b.legend.season; }),
      allStars: L.allStars ? copy(L.allStars) : null };
  }
  // contract v7 for older saves: history fields, and generated stars with an old pool nickname get a name/skill nickname
  function upgradeNickModel(st) {
    var used = null, tops = specTops(st);
    st.league.teams.forEach(function (t) {
      t.titles = t.titles || [];
      t.roster.forEach(function (p) { if (p.yrs == null) p._seedMe = 1; });
    });
    st.league.teams.forEach(function (t) {
      t.roster.forEach(function (p) {
        if (p._seedMe) {
          delete p._seedMe;
          var maxY = Math.max(0, p.age - 20);
          p.yrs = Math.floor(maxY * Math.pow(rnd(st), 1.4));
          p.as = Math.round(Math.max(0, Math.min(p.yrs, p.age - 22)) * clamp((p.ovr - 80) / 12, 0, 0.85)); p.rings = 0;
        }
      });
    });
    st.league.champions = st.league.champions || [];
    used = usedNicks(st);
    st.league.teams.forEach(function (t) {
      t.roster.forEach(function (p) {
        if (p.nickname && OLD_POOL[p.nickname] && !p.nickSrc) {
          delete used[p.nickname.toLowerCase()];
          p.nickname = null;
          giveNickname({ p: p, t: t }, used, tops);
        }
      });
    });
    st.nickModel = NICK_MODEL;
  }

  // v74 (Shine: "Make the season 82 games"): the NBA's shape. Everybody in the other conference twice (home and away), your own
  // conference three or four times, 41 home and 41 away. Built from the league as it is, so it holds for any set of teams:
  // the counts are evened out until they add up to n. `keep` = games already on the calendar that must stay where they are.
  function buildSchedule(st, n, keep) {
    var me = st.player.teamId, mine = confOf(me), cnt = {}, slots = [], total = 0, i;
    var ids = shuffle(st, st.league.teams.filter(function (t) { return t.id !== me; }).map(function (t) { return t.id; }));
    var near = ids.filter(function (id) { return confOf(id) === mine; }), far = ids.filter(function (id) { return confOf(id) !== mine; });
    if (!ids.length) return (keep || []).slice();
    if (!near.length) near = far;
    ids.forEach(function (id) { cnt[id] = near.indexOf(id) >= 0 ? 3 : 2; total += cnt[id]; });
    for (i = 0; total < n; i++) { cnt[near[i % near.length]]++; total++; }
    for (i = 0; total > n; i++) { var x = ids[i % ids.length]; if (cnt[x] > 0) { cnt[x]--; total--; } }
    var extra = ri(st, 0, 1);   // an odd series: one team hosts the extra game, the next one doesn't
    ids.forEach(function (id) {
      var c = cnt[id], h = Math.floor(c / 2); if (c % 2) h += (extra++) % 2;
      for (var k = 0; k < c; k++) slots.push({ opp: id, home: k < h });
    });
    (keep || []).forEach(function (g) {
      var at = -1; slots.forEach(function (s, j) { if (s.opp === g.opp && (at < 0 || (s.home === g.home && slots[at].home !== g.home))) at = j; });
      slots.splice(at < 0 ? 0 : at, 1);
    });
    // the order: spread the rematches out and keep home stands and road trips short
    var best = null, bad = Infinity;
    for (var tries = 0; tries < 12 && bad > 0; tries++) {
      var left = shuffle(st, slots.slice()), out = (keep || []).slice(), b = 0;
      while (left.length) {
        var pickI = 0, top = -Infinity, run = 0, last = out[out.length - 1], rem = {}, hl = 0;
        for (i = out.length - 1; i >= 0 && out[i].home === last.home; i--) run++;
        left.forEach(function (s) { rem[s.opp] = (rem[s.opp] || 0) + 1; if (s.home) hl++; });
        left.forEach(function (s, j) {
          var gap = 99; for (var k = out.length - 1; k >= 0 && k >= out.length - 14; k--) if (out[k].opp === s.opp) { gap = out.length - k; break; }
          var v = rnd(st) * 6 + rem[s.opp] * 3 - (gap < 14 ? (14 - gap) * 2 : 0) + (s.home ? hl : left.length - hl) / left.length * 8;
          if (last && s.home === last.home) v -= run >= 4 ? 60 : run >= 2 ? 5 : 0;
          if (gap < 4) v -= 100;
          if (v > top) { top = v; pickI = j; }
        });
        if (top < -20) b++;
        var g = left.splice(pickI, 1)[0]; out.push({ opp: g.opp, home: g.home, played: false });
      }
      if (b < bad) { bad = b; best = out; }
    }
    return best;
  }
  function makeSchedule(st) { delete st.sched0; return buildSchedule(st, seasonGames(st)); }
  // v85 (Shine): the season settings, picked after the city introduces itself: st.rules = { games, qlen, play }.
  // games: how long a season is, qlen: minutes in a quarter of a live game, play: 'full' (every possession is yours) or
  // 'moments' (the game sims and calls you in, moments.js). A save without rules plays 82 games, as before.
  var RULE_GAMES = [24, 32, 82], RULE_QLEN = [6, 12], RULE_PLAY = ['moments', 'full'];
  function rules(st) { return (st && !st.commish && st.rules) || null; }
  function seasonGames(st) { var r = rules(st); return r && RULE_GAMES.indexOf(r.games) >= 0 ? r.games : REG_GAMES; }
  // Quarter length and play style count from the next game. A new season length counts now if no game of this season has
  // been played (the opener stays the opener), else from next season. Returns { ok, games: 'now' | 'next' | 'same' }.
  function setRules(st, o) {
    if (!st || st.commish || !st.player || !o) return { ok: false };
    var r = st.rules || { v: 1, games: REG_GAMES, qlen: 12, play: 'full' }, when = 'same';
    if (RULE_GAMES.indexOf(+o.games) >= 0) r.games = +o.games;
    if (RULE_QLEN.indexOf(+o.qlen) >= 0) r.qlen = +o.qlen;
    if (RULE_PLAY.indexOf(o.play) >= 0) r.play = o.play;
    st.rules = r;
    if (r.games !== regGames(st)) {
      when = 'next';
      if (st.phase === 'regular' && asPlayed(st) === 0 && !(st.broadcast && !st.broadcast.done)) {
        delete st.sched0;
        st.schedule = buildSchedule(st, r.games, st.schedule.slice(0, 1)); when = 'now';
      }
    }
    return { ok: true, games: when };
  }
  // the season in this save: its own length (a season that began before v74 may still be a 24-game one)
  function regGames(st) { return (st && st.schedule && st.schedule.length) || REG_GAMES; }
  // v74: everything that builds up game by game (XP, fans, fame, trust, bonuses, sponsors) was balanced on a 24-game season.
  // One regular-season game now counts for 24 / 82 of what it did, so a year is still worth a year. Playoff games are as before.
  function seasonPace(st) { return st && st.phase === 'regular' ? Math.min(1, PACE_GAMES / regGames(st)) : 1; }
  function chanceRound(st, x) { var f = Math.floor(x); return f + (x > f && chance(st, x - f) ? 1 : 0); }
  // the share of a season's salary one game pays. A season stretched part-way had already paid part of it at the old rate.
  function payShare(st) {
    var z = st && st.sched0, n = regGames(st);
    return z && z.s === st.season && n > z.k ? (1 - z.k / z.n) / (n - z.k) : 1 / n;
  }
  // a save from before v74: a season that hasn't reached its All-Star break is stretched to the full length, keeping every
  // game played and the next one on the calendar. Past the break it finishes as it is and the next season is a full one.
  function stretchSeason(st) {
    if (st.rules || st.phase !== 'regular' || st.schedule.length >= REG_GAMES || (st.broadcast && !st.broadcast.done)) return false;
    var k = asPlayed(st), n = st.schedule.length, A = asCur(st);
    if (k >= asBreakAt(st) || (A && A.done)) return false;
    st.schedule = buildSchedule(st, REG_GAMES, st.schedule.slice(0, k + 1));
    if (k) st.sched0 = { s: st.season, k: k, n: n };
    return true;
  }

  // ------------------------------------------------------------------ Team sims (AI vs AI)
  // contract v8: a rotation's intangibles (top 8 by OVR): hustle helps every night, composure mostly in the playoffs
  // v107: how much better a team plays than its overalls say, in OVR points: its regulars' traits, the best men counting most
  function teamTools(t) { var T = ToolsMod(), s = 0, w = 0; t.roster.slice(0, RATE_W.length).forEach(function (p, i) { s += T.edge(p) * RATE_W[i]; w += RATE_W[i]; }); return w ? s / w : 0; }
  // v119: the same for its badges (next to what a team of its overalls usually has), and how much of the gene closes its games
  function teamBadges(t) { var B = BadgeMod(), s = 0, w = 0; if (!B) return 0; t.roster.slice(0, RATE_W.length).forEach(function (p, i) { s += B.edge(p) * RATE_W[i]; w += RATE_W[i]; }); return w ? s / w : 0; }
  function teamGene(t) { var B = BadgeMod(), n = 0; if (B) t.roster.slice(0, 6).forEach(function (p, i) { if (B.of(p).gene) n += i < 3 ? 1 : 0.5; }); return Math.min(2, n); }
  function teamTraits(t) {
    var r = t.roster.slice(0, 8);
    return { tools: teamTools(t) + teamBadges(t), clutch: teamGene(t), hustle: avgTrait(r, 'hustle'), mind: r.length ? r.reduce(function (s, x) { return s + clutchMind(x); }, 0) / r.length : 50 };
  }
  // v161: a team that is losing on purpose keeps veterans out (frontoffice.js sitters). The team as it takes the floor tonight: the same one,
  // or a copy without them, rated on who is left
  function playing(st, t) {
    var F = FOMod(), out = F && st.fo && F.sitters ? F.sitters(st, t) : null; if (!out) return t;
    var c = Object.assign({}, t); c.roster = t.roster.filter(function (p) { return out.indexOf(p.id) < 0; });
    if (c.roster.length < 8) return t;
    c.rating = computeRating(c); return c;
  }
  // v164 (Shine: "it's about making a system where stuff like that is possible while keeping the stats and standings realistic"). A simmed
  // game used to be decided from the top down: a coin weighted by the two ratings picked the winner, a score was made up around it, and
  // the points were handed out afterwards. Nothing a player did could win a game, so the best team on paper always came out on top and nobody
  // could go off. Now it is played, possession by possession (playGame, next to the box scores), and whoever scored more has won.
  // The ratings still say what is LIKELY (gameEdge): what happens is up to the men on the floor.
  // gameEdge: the points team a is expected to win by. The parts: { rate: the ratings, coach and traits as before; gel; belief; home }
  var EDGE_K = 0.92, HOME_PTS = 2.3, HOME_PO = 1.75, GAME_SD = 12.6;   // HOME_PO: the building is louder in the playoffs (home teams win about 61%), which is also what makes 3-0 so hard to come back from
  function chanceOf(edge) { return 1 / (1 + Math.exp(-1.65 * edge / GAME_SD)); }   // (1.65: the bell curve as a logistic)
  function gameEdge(st, a, b, aHome, big) {
    var ta = teamTraits(a), tb = teamTraits(b), P = leaguePar(st);
    var rate = a.rating + planFit(st, a) - b.rating - planFit(st, b) + (ta.hustle - tb.hustle) * 0.08 + ta.tools - tb.tools;
    return rate * EDGE_K + gelOf(a, st, P) - gelOf(b, st, P) + (beliefOf(st, a) - beliefOf(st, b)) * BELIEF + (aHome ? HOME_PTS : -HOME_PTS) * (big ? HOME_PO : 1);
  }
  // ---- GEL. Five men who know each other play better than their ratings, five strangers play worse. How long a team's regulars have
  // been together (seasons, and the games of this one), next to the usual team of the league, so it is nobody's gift: a team that
  // trades for three stars in one summer starts behind and grows into it, a core that stays together is worth more than it looks.
  var GEL_K = 5, GEL_T = 1.3;
  function tenure(p, t, S) {
    var x = p.sx && p.sx.s === S && p.sx.t === t.id && p.sx.r ? p.sx.r[0] / 82 : 0;
    return 1 - Math.exp(-((p.yrs || 0) + x) / GEL_T);
  }
  function togetherness(t, S) { var s = 0, w = 0; t.roster.slice(0, RATE_W.length).forEach(function (p, i) { s += tenure(p, t, S) * RATE_W[i]; w += RATE_W[i]; }); return w ? s / w : 0; }
  function gelOf(t, st, P) { return clamp((togetherness(t, st.season) - P.gel) * GEL_K, -2.5, 2.5); }
  // ---- BELIEF (Shine: "symbolically i think its a heart"). A team that keeps winning games it should have lost starts to believe it can, and
  // one that keeps losing the ones it should have won starts to doubt. It moves with every result by how surprising it was, so beating bad
  // teams teaches nobody anything, and it wears off in a few weeks. Who a team is decides how it takes it: a hustling team makes more of a
  // big win, a composed one forgets a bad loss. In the playoffs every game counts double: that is where a run comes from. Part of it is still
  // there in the fall. t.bel: [season, -1 to 1], worth up to BELIEF points a game.
  var BELIEF = 5, BEL_K = 0.1, BEL_KEEP = 0.96, BEL_MAX = 0.5, BEL_NEXT = 0.4;
  function beliefOf(st, t) { var b = t.bel; return !b ? 0 : b[0] === st.season ? b[1] : b[0] === st.season - 1 ? b[1] * BEL_NEXT : 0; }
  function moveBelief(st, t, won, p, po) {   // p: the chance it had
    var list = t.roster.slice(0, 8), up = won ? 1 + (avgTrait(list, 'hustle') - 50) / 80 : 1 - (mean(list.map(clutchMind)) - 50) / 80;
    t.bel = [st.season, Math.round(clamp(beliefOf(st, t) * (po ? 1 : BEL_KEEP) + (won ? 1 - p : -p) * BEL_K * clamp(up, 0.5, 1.5) * (po ? 2 : 1), -BEL_MAX, BEL_MAX) * 1e4) / 1e4];
  }
  // a game went into the books: what everybody takes out of it. p: the chance team a had, la and lb: the box score
  function settle(st, a, b, r, la, lb, p, po) {
    moveBelief(st, a, r.a > r.b, p, po); moveBelief(st, b, r.b > r.a, 1 - p, po);
    [[a, la], [b, lb]].forEach(function (x) {
      var cs = coachStyle(x[0]);
      x[1].forEach(function (L) {
        if (L.pl.isMe || !L.min) return;
        if (!L.exp) { var q = shotProfile(L.pl, cs, L); L.exp = L.fga * (q.r3 * 3 * q.p3 + (1 - q.r3) * 2 * q.p2) + L.fta * q.pft; }
        believe(st, L);
      });
    });
    story('game', st, { a: a, b: b, sa: r.a, sb: r.b, la: la, lb: lb, po: po ? (st.playoff && st.playoff.round) || 0 : 0, gw: r.gw || null });
  }
  // ---- how the league as a whole looks, once a fortnight (kept in the save: the same night plays the same after a reload)
  //  gel: how long the usual team has been together   lean: how much more the usual team gives on offence than on defence
  //  wall: how much better the usual team guards the paint than the arc
  function teamLean(t) { var s = 0, w = 0; t.roster.slice(0, RATE_W.length).forEach(function (p, i) { s += (offenseOf(p.attrs) - guarding(p.attrs)) * RATE_W[i]; w += RATE_W[i]; }); return w ? s / w : 0; }
  function inside(p) { return (+p.attrs.intD || 40) * 0.6 + (+p.attrs.block || 40) * 0.4; }
  function outside(p) { return (+p.attrs.perD || 40) * 0.75 + (+p.attrs.steal || 40) * 0.25; }
  function bestOf(list, f, n) { var v = list.slice(0, 8).map(f).sort(function (x, y) { return y - x; }).slice(0, n); return mean(v); }
  function teamWall(list) { return bestOf(list, inside, 2) - bestOf(list, outside, 3); }
  function leaguePar(st) {
    var L = st.league, n = 0; L.teams.forEach(function (t) { n += t.w + t.l; });
    var key = st.season + ':' + Math.floor(n / L.teams.length / 7);
    if (L.par && L.par.k === key) return L.par;
    return (L.par = { k: key, gel: mean(L.teams.map(function (t) { return togetherness(t, st.season); })), lean: mean(L.teams.map(teamLean)), wall: mean(L.teams.map(function (t) { return teamWall(t.roster); })) });
  }
  function simGame(st, a, b, aHome, big) {
    var g = playGame(st, playing(st, a), playing(st, b), aHome, big);
    return { a: g.a, b: g.b, aWin: g.a > g.b, ot: g.ot, box: g.box, gw: g.gw, p: chanceOf(g.edge) };
  }
  // v21 (Dynamite): the other games on the night of your next game are fixed ahead of time (`st.slate`), so the studio
  // show can preview them before they are played. Drawn with its own generator: the career's rng is not advanced.
  // Old saves have no slate: one is made the first time it is asked for, and simWeek falls back to the old shuffle.
  function weekSlate(st) {
    var g = nextGame(st); if (!g) return null;
    var key = st.season + ':' + st.phase + ':' + g.week, games = [], me = st.player.teamId;
    if (st.slate && st.slate.key === key && Array.isArray(st.slate.games)) return st.slate;
    var cal = st.phase === 'regular' && cmOn(st) ? cmCal(st) : null, row = cal && cal.g[g.week - 1];
    if (row && row.length > 2) {   // v137: a commissioner's league plays the night its calendar set (home side first)
      for (var q = 0; q + 1 < row.length; q += 2) if (cal.t[row[q]] !== me && cal.t[row[q + 1]] !== me) games.push([cal.t[row[q]], cal.t[row[q + 1]], 1]);
    } else if (st.phase === 'regular') {
      var x = (strHash(key) ^ (st.rng >>> 0)) >>> 0, r = function () { x = (x + 0x6D2B79F5) >>> 0; var t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      var free = st.league.teams.filter(function (t) { return t.id !== me && t.id !== g.opp.id; }).map(function (t) { return t.id; });
      for (var i = free.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), tmp = free[i]; free[i] = free[j]; free[j] = tmp; }
      for (i = 0; i + 1 < free.length; i += 2) games.push([free[i], free[i + 1], r() < 0.5 ? 1 : 0]);
    } else if (st.phase === 'playoffs' && st.playoff && st.playoff.bracket) {
      // v64: tonight's other playoff games: the next game of every other matchup still going in this round
      poTonight(st).forEach(function (m) { var aH = poHomeA(m); games.push(aH ? [m.a, m.b, 1] : [m.b, m.a, 1]); });
    }
    st.slate = { key: key, games: games };
    return st.slate;
  }
  function simWeek(st, busy, key) {
    var sl = st.slate, pairs = null, seen = {};
    if (sl && key && sl.key === key && Array.isArray(sl.games)) {
      pairs = [];
      sl.games.forEach(function (gm) {
        var a = team(st, gm[0]), b = team(st, gm[1]);
        if (!pairs || !a || !b || a === b || busy.indexOf(a.id) >= 0 || busy.indexOf(b.id) >= 0 || seen[a.id] || seen[b.id]) { pairs = null; return; }
        seen[a.id] = seen[b.id] = 1;
        if (gm[3]) { if (st._cap && gm[4]) st._cap.push(gm[4]); return; }   // v46: played on the off day before (days.js): already counted
        pairs.push([a, b, !!gm[2]]);
      });
    }
    if (!pairs) {
      pairs = [];
      var free = shuffle(st, st.league.teams.filter(function (t) { return busy.indexOf(t.id) < 0; }));
      for (var i = 0; i + 1 < free.length; i += 2) pairs.push([free[i], free[i + 1], chance(st, 0.5)]);
    }
    pairs.forEach(function (pr) {
      var r = simGame(st, pr[0], pr[1], pr[2]);
      if (r.aWin) { pr[0].w++; pr[1].l++; } else { pr[0].l++; pr[1].w++; }
      recordAIGame(st, pr[0], pr[1], r, pr[2], false);   // contract v9: box score for both teams
    });
  }
  // v46 (Shine: "players play every other day"): on the off day between two of your games, part of the next night's
  // slate is played (days.js picks which). playSlateGame plays one of them now: with the score you watched from the
  // courtside seats when you went (score = { a, b }, a = the slate's first team), else simulated. The game is marked in
  // the slate (gm[3] = 1, gm[4] = its studio-show summary) so the night itself skips it and still reports it.
  function playSlateGame(st, idx, score, box) {
    var sl = weekSlate(st); if (!sl || st.phase !== 'regular') return null;
    var gm = sl.games[idx]; if (!gm || gm[3]) return gm ? { done: true, sa: gm[4] && gm[4].sa, sb: gm[4] && gm[4].sb } : null;
    var a = team(st, gm[0]), b = team(st, gm[1]); if (!a || !b) return null;
    var r = score && score.a != null && score.b != null && score.a !== score.b ? { a: +score.a, b: +score.b, aWin: +score.a > +score.b } : simGame(st, a, b, !!gm[2]);
    if (r.aWin) { a.w++; b.l++; } else { a.l++; b.w++; }
    var keep = st._cap; st._cap = [];
    recordAIGame(st, a, b, r, !!gm[2], false, box);
    var cap = st._cap[0] || { a: a.id, b: b.id, home: gm[2] ? 1 : 0, sa: r.a, sb: r.b, po: 0 };
    cap.pre = 1; st._cap = keep; if (!keep) delete st._cap;
    gm[3] = 1; gm[4] = cap;
    return { done: false, sa: r.a, sb: r.b, aWin: r.aWin, watched: !!(score && score.a != null) };
  }
  // the chance the home side (a) wins, as simGame sees it (no dice rolled): for previews
  function simOdds(st, a, b, aHome, big) {
    a = team(st, a); b = team(st, b);
    if (!a || !b) return 0.5;
    return chanceOf(gameEdge(st, playing(st, a), playing(st, b), aHome, big));
  }
  function standings(st) {
    return st.league.teams.map(function (t) {
      var g = t.w + t.l;
      return { team: t, w: t.w, l: t.l, pct: g ? t.w / g : 0 };
    }).sort(function (x, y) { return (y.pct - x.pct) || (y.w - x.w) || (y.team.rating - x.team.rating) || (x.team.id < y.team.id ? -1 : 1); });
  }

  // v64: NBA playoffs (see the playoffs block further down). Rounds: 0 play-in, 1 first round, 2 conference
  // semifinals, 3 conference finals, 4 the Finals, 5 over.
  function myPlayoffMatch(st) {
    var pf = st.playoff, me = st.player.teamId;
    if (!pf || !pf.bracket || !pf.fmt) return null;
    var list = poList(pf);
    for (var i = 0; i < list.length; i++) { var m = list[i]; if (m && !m.winner && (m.a === me || m.b === me)) return m; }
    return null;
  }
  function nextGame(st) {
    if (!st) return null;
    if (st.phase === 'regular') {
      for (var i = 0; i < st.schedule.length; i++) {
        var g = st.schedule[i];
        if (!g.played) return { opp: team(st, g.opp), home: g.home, label: 'Game ' + (i + 1) + ' of ' + st.schedule.length, week: i + 1 };
      }
      return null;
    }
    if (st.phase === 'playoffs' && st.playoff && st.playoff.alive) {
      var m = myPlayoffMatch(st), me = st.player.teamId;
      if (m && !m.winner) {
        var meA = m.a === me, aH = poHomeA(m);
        return { opp: team(st, meA ? m.b : m.a), home: meA ? aH : !aH, label: poLabel(st.playoff, m), week: regGames(st) + (st.playoff.n || 0) + 1,
          series: poSeriesView(st, m), round: st.playoff.round };
      }
    }
    return null;
  }

  // ------------------------------------------------------------------ League helpers
  function team(st, id) {
    if (id && typeof id === 'object') return id;
    var ts = st.league.teams;
    for (var i = 0; i < ts.length; i++) if (ts[i].id === id) return ts[i];
    return null;
  }
  function myTeam(st) { return team(st, st.player.teamId); }
  function teamName(t) { return t.city + ' ' + t.name; }

  function meEntry(st) {
    var p = st.player, hon = myHonors(st);
    var parts = String(p.name).split(' ');
    return { id: 'me', isMe: true, name: p.name, first: parts[0], last: parts.length > 1 ? parts[parts.length - 1] : p.name,
      itg: p.itg, ib: p.ib || 0, eye: p.eye || 0, nickname: p.nickname || null, nickSrc: p.nickSrc || null, nickWhy: nickWhy(p, true), legendOf: p.legendOf || null,
      origin: p.origin || 'normal', origin2: p.origin2 || null, traits: copy(p.traits || makeTraits('normal')), ath: myTools(p).ath, iq: p.iq, gene: !!p.gene, originPick: !!p.originPick, tendOv: p.tendOv ? copy(p.tendOv) : undefined,
      yrs: hon.yrs, as: hon.as, rings: hon.rings, asAll: hon.asAll, ringsAll: hon.ringsAll,
      pos: p.position, number: p.number, age: p.age, look: p.look, attrs: copy(p.attrs), build: hasBuild(p) ? copy(p.build) : undefined,
      ovr: ovr(p), archetype: p.archetype || archetypeOf(p.attrs, p.look, p.position),
      potential: p.potential || potentialOf(p.attrs, p.look, p.position, p.age), star: false,
      superstar: false, seed: 0, trust: coachTrustOf(st) };
  }
  function coachTrustOf(st) { var F = FOMod(); try { return F && st.fo ? F.coachTrust(st) : 0; } catch (e) { return 0; } }
  function superCut(st) { // OVR of the 15th best league player
    var all = [];
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { all.push(p.ovr); }); });
    all.sort(function (a, b) { return b - a; });
    return all[N_SUPER - 1] || 99;
  }
  // v11 exhibition: any two league teams, their starters and coaching plans, for a spectated live game (nothing is saved)
  function exhibition(st, aId, bId, real) {   // real (v161): a game that counts, so whoever is sitting out tonight sits
    var A = team(st, aId), B = team(st, bId), C = CoachMod();
    if (!A || !B || A === B) return null;
    var on = function (t) { return real ? playing(st, t).roster : t.roster; };
    var lu = { us: startersOf(on(A), null), them: startersOf(on(B), null) };
    var pub = function (x) {
      return { id: x.id, name: x.name, last: x.last, number: x.number, pos: x.pos, look: x.look, isMe: false, star: !!x.star, superstar: !!x.superstar,
        ovr: x.ovr, nickname: x.nickname || null, archetype: (x.archetype && x.archetype.name) || '' };
    };
    var plan = function (t) { try { return C ? C.planFor(t, on(t)) : null; } catch (e) { return null; } };
    return { exhibition: true, my: A, opp: B, home: true, lu: lu, lineups: { us: lu.us.map(pub), them: lu.them.map(pub) },
      gplan: { us: plan(A), them: plan(B) }, score: { us: 0, them: 0 }, myLine: {}, sat: false };
  }
  function teamRoster(st, teamId) {
    var t = team(st, teamId || st.player.teamId);
    if (!t) return [];
    var list = t.roster.map(function (p) { var c = copy(p); c.teamId = t.id; c.nickWhy = nickWhy(p); return c; });
    if (t.id === st.player.teamId && !st.commish) {   // v66: commissioner mode has no player of yours
      var me = meEntry(st); me.teamId = t.id;
      me.superstar = me.ovr >= superCut(st);
      list.push(me);
    }
    list.sort(function (a, b) { return b.ovr - a.ovr || (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0); });
    starFlags(list);
    return list;
  }
  // the best players in the league. v143: by MVP rating (`mvpBoard`), not by overall
  function leagueLeaders(st) {
    var all = [];
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { all.push({ player: p, team: t }); }); });
    var me = st.commish ? null : meEntry(st), mt = myTeam(st);
    if (me) { me.superstar = me.ovr >= superCut(st); all.push({ player: me, team: mt }); }
    var B = {}; mvpBoard(st).forEach(function (r) { B[r.id] = r; }); all.forEach(function (x) { x.mvp = B[x.player.id]; });
    all.sort(function (a, b) { return b.mvp.v - a.mvp.v || b.player.ovr - a.player.ovr || (b.player.isMe ? 1 : 0) - (a.player.isMe ? 1 : 0); });
    var out = [], myRank = 0;
    all.forEach(function (x, i) { if (x.player.isMe) myRank = i + 1; });
    var view = function (x) { if (x.player.isMe) return x.player; var c = copy(x.player); c.teamId = x.team.id; c.nickWhy = nickWhy(x.player); return c; };
    for (var i = 0; i < all.length && out.length < 25; i++) out.push({ player: view(all[i]), team: all[i].team, rank: i + 1, mvp: all[i].mvp });
    if (myRank > 25) out.push({ player: me, team: mt, rank: myRank, mvp: all[myRank - 1].mvp });
    return out;
  }
  function findPlayer(st, id) {
    if (id === 'me') return meEntry(st);
    return findAny(st, id);
  }
  function findAny(st, id) {   // v24: league rosters and the free-agent pool
    for (var i = 0; i < st.league.teams.length; i++) {
      var r = st.league.teams[i].roster;
      for (var j = 0; j < r.length; j++) if (r[j].id === id) return r[j];
    }
    var pool = st.fo && st.fo.pool;
    if (pool) for (var k = 0; k < pool.length; k++) if (pool[k].id === id) return pool[k];
    return null;
  }

  // ------------------------------------------------------------------ Career creation / persistence
  function newSeasonEntry(st) {
    return { season: st.season, teamId: st.player.teamId, gp: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, w: 0, l: 0,
      result: 'In progress', awards: [] };
  }
  function emptyLine() { return { gp: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 }; }
  function curEntry(st) {
    var ss = st.player.career.seasons, e = ss[ss.length - 1];
    if (!e || e.season !== st.season) { e = newSeasonEntry(st); ss.push(e); }
    return e;
  }

  function addNews(st, text) {
    st.news = st.news || [];
    st.news.unshift({ text: text, t: Date.now() });
    if (st.news.length > 30) st.news.length = 30;
  }
  // Recompute YOUR archetype + potential. Returns the new archetype when it visibly changed (family, tier, hybrid), else null.
  function refreshArchetype(st, silent) {
    var p = st.player, old = p.archetype && typeof p.archetype === 'object' ? p.archetype : null;
    var a = archetypeOf(p.attrs, p.look, p.position, old && ARCH_BY_ID[old.id] ? old.id : null);
    p.archetype = a;
    if (hasBuild(p)) {   // v16: the potential IS the build; the next tier is out of reach only when the build stops short of it
      p.potential = archetypeOf(p.build, p.look, p.position, a.tier >= 2 ? a.id : null, 6);
      if (a.next && a.next.needs) a.next.capped = a.next.needs.some(function (n) { return n.value > p.build[n.key]; });
    } else p.potential = potentialOf(p.attrs, p.look, p.position, p.age);
    if (!old || !old.tier || old.name === a.name && old.tier === a.tier) return null;
    var msg;
    if (old.id !== a.id) msg = 'You\'ve become ' + aOrAn(a.name) + ' ' + a.name + '! ' + a.desc;
    else if (a.tier > old.tier) msg = a.tier === 3 ? 'ELITE! You\'re now one of the league\'s elite ' + a.base + 's.' : 'You\'ve grown into ' + aOrAn(a.base) + ' ' + a.base + '!';
    else if (a.modifier && a.modifier !== old.modifier) msg = 'Hybrid unlocked: ' + a.name + '!';
    else msg = 'Archetype update: ' + a.name + (a.tier < old.tier ? ' (' + a.tierLabel + ')' : '');
    if (!silent) addNews(st, msg);
    return a;
  }

  function ordinal(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  // ---- v12 draft night (Shine): the official league, worst record (rating) picks first. Each team either takes you or
  // the best other prospect on their board: you go when your value plus how badly they need your position beats the
  // best player left. The Chosen One goes first overall.
  var _draftTeams = null;
  function draftTeams() {
    if (_draftTeams) return _draftTeams;
    var tmp = { rng: 1, season: 1, phase: 'regular', news: [], gameLog: [], player: { teamId: START_TEAM, name: '~draft~' } };
    makeLeague(tmp);
    _draftTeams = tmp.league.teams.map(function (t) {
      return { id: t.id, abbr: t.abbr, city: t.city, name: t.name, primary: t.primary, secondary: t.secondary, emblem: t.emblem, rating: t.rating,
        gm: t.gm ? { name: t.gm.name, first: t.gm.first, last: t.gm.last, risk: t.gm.risk, ego: t.gm.ego, biz: t.gm.biz } : null,   // v28c: who signs your rookie deal
        roster: t.roster.map(function (r) { return { pos: r.pos, ovr: r.ovr, age: r.age }; }) };
    });
    return _draftTeams;
  }
  var POS_WORD = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'center' };
  function draftNight(o) {
    o = o || {};
    var CR = careerOrigin(o.origin), pos = normPos(o.position || 'SG'), R = typeof o.R === 'function' ? o.R : Math.random;
    var g = function () { var u = 0, v = 0; while (u === 0) u = R(); while (v === 0) v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    var ovr = o.attrs ? Math.min(ovrFor(o.attrs, pos), CR.ovrCap) : 55, val = ovr + CR.value + (CR.age <= 19 ? 0.5 : 0);
    var teams = draftTeams().slice().sort(function (a, b) { return a.rating - b.rating || (a.id < b.id ? -1 : 1); });
    var bestAt = function (t, ps) { var b = 40; t.roster.forEach(function (r) { if (r.pos === ps && r.ovr > b) b = r.ovr; }); return b; };
    var order = [], mine = null;
    for (var i = 0; i < teams.length && !mine; i++) {
      var t = teams[i], myBest = bestAt(t, pos), need = clamp((70 - myBest) * 0.25, -2, 3);
      var alt = 65.5 - i * 0.3 + g() * 1.8;
      var take = CR.spotlight ? true : (val + need > alt || i === teams.length - 1);
      var tv = { id: t.id, abbr: t.abbr, city: t.city, name: t.name, primary: t.primary, secondary: t.secondary, emblem: t.emblem, rating: t.rating, gm: t.gm };
      if (take) {
        mine = { pick: i + 1, team: tv, why: need >= 3 ? 'They need a ' + POS_WORD[pos] + ' badly' : need >= 0.5 ? 'A ' + POS_WORD[pos] + ' fits their plans' : 'Best player on their board' };
        break;
      }
      // who they take instead: the position they need most
      var worst = null, wv = 99;
      POSITIONS.forEach(function (ps) { var b = bestAt(t, ps) + g() * 2.5; if (b < wv) { wv = b; worst = ps; } });
      order.push({ pick: i + 1, team: tv, took: worst, why: need < 0.5 ? 'Already set at ' + pos : worst !== pos ? 'Needed a ' + POS_WORD[worst] + ' more' : 'Liked another ' + POS_WORD[pos] + ' more' });
    }
    return { year: yearOf(0) + 1, ovr: ovr, before: order, pick: mine.pick, team: mine.team, why: mine.why, teams: teams.length };
  }
  function newCareer(opts) {
    opts = opts || {};
    var pos = POSITIONS.indexOf(opts.position) >= 0 ? opts.position : 'SG';
    var seed = opts.seed != null ? (opts.seed >>> 0) : ((Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0);
    var st = { version: 3, attrModel: ATTR_MODEL, ovrModel: OVR_MODEL, impactModel: IMPACT_MODEL, originModel: ORIGIN_MODEL, statModel: STAT_MODEL, rng: seed, season: 1, phase: 'regular', news: [], offersCache: null, gameLog: [] };
    var look = { skin: 2, hair: 'buzz', hairColor: '#1a1a1a', headband: null, shoes: '#f4f1ff', beard: false };
    if (opts.look) for (var k in opts.look) if (Object.prototype.hasOwnProperty.call(opts.look, k)) look[k] = opts.look[k];
    var b = normLook(look, pos);
    look.heightIn = b.h; look.weightLb = b.w; look.wingspanIn = b.ws;
    // contract v4: the user's own build (validated: base <= v <= createCap, spend <= CREATE_POOL; out-of-range values are
    // clamped and an overspend trimmed), else the suggested build. opts.focus (family id) steers the suggested build.
    var OM = OriginMod(), org = OM && opts.origin && OM.BY_ID[opts.origin] ? opts.origin : 'normal', CR = careerOrigin(org);
    // v16: opts.attrs is the BUILD (the player at 99 OVR). He enters the league as the 60 OVR version of it (70 for
    // The Chosen One) and grows back up to it.
    var vb = opts.attrs ? validateBuild(pos, look, opts.attrs, org) : null;
    var build = vb && vb.valid ? vb.attrs : autoBuild(pos, look, opts.focus, org);
    var attrs = buildStart(build, CR.ovrCap);
    // v12 draft night: the team that drafted you (opts.teamId) and where (opts.pick); rookie scale pays the top picks more
    var D = opts.draft && typeof opts.draft === 'object' ? opts.draft : null, pk = D ? clamp(parseInt(D.pick, 10) || 0, 0, 60) : 0;
    var drafted = D && D.teamId && TEAM_DEFS.some(function (d) { return d[2].toLowerCase() === D.teamId; }) ? D.teamId : START_TEAM;
    var p = { name: String(opts.name || 'Rookie').slice(0, 18), number: clamp(parseInt(opts.number, 10) || 0, 0, 99),
      position: pos, look: look, age: CR.age, attrs: attrs, archetype: null, potential: null, xp: 0, xpM: REG_GAMES, skillPoints: 3, cash: 0,
      energy: 100, fame: 5, teamId: START_TEAM, contract: null, owned: [], career: { seasons: [] } };
    // v24: the rookie scale ($15M for the first pick, down the board; 4 years). Undrafted: 2 years at the minimum.
    var FOn = FOMod();
    p.contract = FOn ? { amt: pk ? FOn.rookieScale(pk) : FOn.MIN_SAL, start: 1, end: pk ? 4 : 2, signed: 1, team: drafted, rookie: pk ? 1 : undefined, role: 'Starter' }
      : { salary: 800 + (pk ? Math.max(0, 15 - pk) * 20 : 0), years: 2, role: 'Starter' };
    // contract v8: your origin sets your starting intangibles; v12: career origins (Normal / La Liga / Chosen One) set
    // age, fame, fans and the spotlight
    p.build = copy(build); p.buildModel = BUILD_MODEL; p.startOvr = CR.ovrCap;
    p.origin = org;
    p.traits = makeTraits(p.origin);
    p.fame = CAREER_ORIGINS[org] ? CR.fame : clamp(p.fame + (OM ? OM.get(p.origin).fame : 0), 0, 100);
    p.fans = CR.fans;
    if (CR.spotlight) { p.spotlight = 'on'; p.traits.composure = clamp(p.traits.composure + 8, TRAIT_MIN, TRAIT_MAX); }   // used to cameras since 16
    if (D) p.draft = { year: yearOf(0) + 1, pick: pk || null, teamId: drafted, from: CR.from, school: D.school ? String(D.school).slice(0, 40) : null };
    if (opts.flash && typeof opts.flash === 'object') applyFlash(p, opts.flash);   // v20: the flashback you played on draft night
    st.player = p;
    clampToCaps(p);
    refreshArchetype(st, true);
    makeLeague(st);              // built with you on START_TEAM, so every career gets the identical league
    p.teamId = drafted;
    var t = myTeam(st);
    fixNumberClash(st, t, p.number);
    st.schedule = makeSchedule(st);
    st.playoff = { round: 0, alive: false, seed: null, seeds: null, bracket: null };
    st.seasonLine = emptyLine();
    curEntry(st);
    if (p.draft && p.draft.pick) addNews(st, 'DRAFT: With the ' + ordinal(p.draft.pick) + ' pick, the ' + teamName(t) + ' select ' + p.name + ' (' + pos + ', ' + fmtHeight(look.heightIn) + ', ' + p.archetype.name + ', ' + (CR.from === 'hs' ? 'straight from high school' : CR.from === 'liga' ? 'from La Liga' : 'from ' + (p.draft.school || 'college')) + ')');
    else addNews(st, 'The ' + teamName(t) + ' sign rookie ' + p.name + ' (#' + p.number + ', ' + pos + ', ' + fmtHeight(look.heightIn) + ', ' + p.archetype.name + ') to a 2-year deal');
    if (FOn && p.draft && p.draft.pick) addNews(st, 'ROOKIE DEAL: ' + p.name + ' signs his rookie-scale contract: 4 years, terms undisclosed');
    if (CR.spotlight) addNews(st, 'THE SPOTLIGHT: Every camera in the league is pointed at ' + p.name + '. Composure under that much pressure is the only thing that matters now');
    if (p.origin2 === 'themiss') addNews(st, 'THE MISS: Two free throws for a state title, and ' + p.name + ' missed them both. The clip has followed him ever since');
    addNews(st, 'Season 1 tips off! Coach ' + t.coach.name + ' and the ' + t.name + (t.rating >= 76 ? ' are chasing a title' : t.rating >= 68 ? ' want to get back to the playoffs' : ' want out of the basement'));
    if (LooksMod()) LooksMod().ensure(st);   // v115
    if (!opts.noSave) save(st);     // v11: noSave builds a throwaway league (exhibition games from the title screen)
    return st;
  }

  function getLS() { if (typeof window !== "undefined" && window.HR.Saves) return window.HR.Saves; try { return (typeof localStorage !== 'undefined' && localStorage) ? localStorage : null; } catch (e) { return null; } }
  function save(st) {
    try {
      var ls = getLS(); if (!ls || !st) return false;
      var names = st.league && st.league._names;
      try {
        if (st.league) delete st.league._names;
        ls.setItem(st.commish ? CM_KEY : SAVE_KEY, JSON.stringify(st));
      } finally { if (names) st.league._names = names; }
      return true;
    } catch (e) { return false; }
  }
  // contract v4 (attribute budget + new OVR) for saves made before it: anyone over TOTAL_MAX is scaled down
  // proportionally above their floor (yours: your creation base; league: ATTR_MIN), then every OVR, team rating,
  // superstar flag, archetype and potential is recomputed. Runs once (st.attrModel marks the model).
  var ATTR_MODEL = 5;
  function upgradeAttrModel(st) {
    var p = st.player;
    if (totalAttrs(p.attrs) > TOTAL_MAX) {
      var base = legacyBase(p.position, p.look);
      fitBudget(p.attrs, function (k) { return base[k]; });
    }
    st.league.teams.forEach(function (t) {
      (t.roster || []).forEach(function (r) { fitBudget(r.attrs, ATTR_MIN, SHAPE_MAX); r.ovr = shapeOvr(r.attrs, r.pos); });
      refreshTeam(t);
    });
    refreshSuperstars(st, false);
    st.attrModel = ATTR_MODEL;
  }
  function load(key) {
    try {
      var ls = getLS(); if (!ls) return null;
      var raw = ls.getItem(key || SAVE_KEY); if (!raw) return null;
      var st = JSON.parse(raw);
      if (!st || st.version !== 3 || !st.player || !st.player.attrs || !st.league || !st.league.teams || !st.schedule) return null;
      if (!!st.commish !== (key === CM_KEY)) return null;   // v66: a career never opens as a commissioner league, or the other way round
      st.rng = (st.rng >>> 0) || 12345;
      st.news = st.news || [];
      st.player.owned = st.player.owned || [];
      if (st.player.fans == null) st.player.fans = Math.round(15000 + (st.player.fame || 0) * 3000);   // v12: fans for old saves
      st.player.contract = st.player.contract || { salary: 800, years: 1, role: 'Starter' };
      st.player.look = lookWithBody(st.player.look, st.player.position);
      st.league.teams.forEach(function (t) {   // v5: every look carries a wingspan (missing -> height + 4)
        (t.roster || []).forEach(function (r) { r.look = lookWithBody(r.look, r.pos); });
        if (t.coach && t.coach.look && !t.coach.look.wingspanIn) t.coach.look.wingspanIn = (t.coach.look.heightIn || 76) + APE_DEF;
      });
      if (st.attrModel !== ATTR_MODEL) upgradeAttrModel(st);
      if (st.ovrModel !== OVR_MODEL) upgradeOvrModel(st);   // v101: a save from the stretched OVR scale (v76) goes back to the plain one
      if (st.hfModel !== HF_MODEL) applyHighFlyers(st);   // v61.4: a handful of high-flyer guards reach older saves too
      // v3: archetypes/potentials are recomputed on load, so v2 saves upgrade in place
      refreshArchetype(st, true);
      st.league.teams.forEach(function (t) { (t.roster || []).forEach(function (r) {
        setArch(r, r.pos, r.archetype && ARCH_BY_ID[r.archetype.id] ? r.archetype.id : null); }); });
      st.seasonLine = st.seasonLine || emptyLine();
      st.playoff = st.playoff || { round: 0, alive: false, seed: null, seeds: null, bracket: null };
      st.league.nextId = st.league.nextId || 5000;
      TEAM_DEFS.forEach(function (d) {   // v24.3: renamed cities (and v25 logo colours) reach older saves (ids unchanged)
        st.league.teams.forEach(function (t) { if (t.id === d[2].toLowerCase()) { t.city = d[0]; t.abbr = d[6] || d[2]; t.primary = d[3]; t.secondary = d[4]; } });
      });
      st.league.teams.forEach(function (t) { t.conf = confOf(t.id); });   // v64: conferences
      if (st.nickModel !== NICK_MODEL) upgradeNickModel(st);
      if (st.originModel !== ORIGIN_MODEL) upgradeOriginModel(st);   // contract v8: origins + intangibles for old saves
      if (LooksMod()) LooksMod().ensure(st);                         // v115: faces, beards and gear for old saves, and everybody's age
      everyTool(st);                                                 // v107: Athleticism and IQ for old saves
      if (st.statModel !== STAT_MODEL) upgradeStatModel(st);         // contract v9: box scores + career stats
      var FOl = FOMod();
      if (FOl) FOl.ensure(st);                                       // v24: GMs, contracts and the cap for old saves
      stretchSeason(st);                                             // v74: 82 games
      if (st.starModel !== STAR_MODEL) upgradeStarModel(st);   // v139: the best players are not all at one position
      if (st.impactModel !== IMPACT_MODEL) upgradeImpactModel(st);   // v138: Intangibles from the season so far
      if (st.wayModel) dropWays(st);                                 // v150
      upgradePlayoffs(st);                                           // v64: an old 8-team bracket restarts as NBA playoffs
      return st;
    } catch (e) { return null; }
  }
  function reset() { try { var ls = getLS(); if (ls) ls.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } }

  // ------------------------------------------------------------------ Progression
  // v74: levels cost as much more as the season is longer, so a game still shows the XP it always did and a season is still
  // worth the same number of levels. XP saved before that is converted once, keeping your level and how far along you were.
  var XP_X = REG_GAMES / PACE_GAMES;
  function xpNeed(lv) { return Math.round((90 + 15 * lv) * XP_X); }
  function xpFix(p) {
    if (!p || p.xpM === REG_GAMES) return;
    var xp = p.xp || 0, lv = 1, cum = 0, to = 0;
    while (xp >= cum + 90 + 15 * lv) { cum += 90 + 15 * lv; to += xpNeed(lv); lv++; }
    p.xp = to + Math.floor((xp - cum) / (90 + 15 * lv) * xpNeed(lv)); p.xpM = REG_GAMES;
  }
  // what n (on the old 24-game scale) is worth today; once: something that happens once a season, however long it is
  function xpAmt(st, n, once) { return Math.round(n * XP_X * (once ? 1 : seasonPace(st)) * myPace(st)); }
  function myPace(st) { return st.commish ? 1 : ToolsMod().pace(myTools(st.player).iq); }   // v108: your own IQ is how fast you develop too
  function level(state) {
    xpFix(state && state.player);
    var xp = (state && state.player && state.player.xp) || 0, lv = 1, cum = 0;
    while (xp >= cum + xpNeed(lv)) { cum += xpNeed(lv); lv++; }
    return { level: lv, xp: xp - cum, next: xpNeed(lv) };
  }
  function upgradeCost(player, key) {
    var v = (player && player.attrs && player.attrs[key]) || 0;
    var c = v < 60 ? 1 : v < 75 ? 2 : v < 90 ? UP_COST_HI[0] : UP_COST_HI[1]; // v4: cheaper at the top, the attribute budget is the long-run limit
    return key === 'pass' && player && player.iq != null ? Math.max(1, c - ToolsMod().passOff(player)) : c;   // v116: Passing comes easier to a man who reads the game
  }
  function gainXP(st, n) {   // n: XP as shown (xpAmt)
    var before = level(st).level;
    st.player.xp += Math.max(0, Math.round(n));
    var after = level(st).level;
    if (after > before) {
      st.player.skillPoints += (after - before) * SP_PER_LEVEL;
      addNews(st, 'LEVEL UP! ' + st.player.name + ' hits level ' + after + ' (+' + (after - before) * SP_PER_LEVEL + ' skill points)');
      return after;
    }
    return null;
  }

  // ------------------------------------------------------------------ Hub actions
  function upgrade(st, key) {
    var p = st.player;
    if (ATTR_KEYS.indexOf(key) < 0) return { ok: false, reason: 'Unknown attribute', value: 0 };
    var v = p.attrs[key], c = upgradeCost(p, key), cp = attrCap(p, key), built = hasBuild(p);
    if (v >= 99) return { ok: false, reason: 'Already maxed', value: v, cap: cp };
    if (v >= cp) return { ok: false, reason: (built ? 'Your build tops out at ' + cp : 'Body limit reached (' + cp + ')'), value: v, cap: cp };
    var tot = built ? 0 : totalAttrs(p.attrs);   // v16: a build is its own budget, the 1,040 total is for older careers
    if (tot >= TOTAL_MAX) return { ok: false, reason: 'Attribute limit reached (' + tot + '/' + TOTAL_MAX + ')', value: v, cap: cp, total: tot, totalMax: TOTAL_MAX, limit: true };
    if (p.skillPoints < c) return { ok: false, reason: 'Need ' + c + ' skill point' + (c > 1 ? 's' : ''), value: v, cap: cp };
    var inc = Math.min(v < 70 ? 2 : 1, TOTAL_MAX - tot);
    p.skillPoints -= c; p.attrs[key] = Math.min(cp, v + inc);
    var arch = refreshArchetype(st), nick = checkMyNickname(st);
    save(st);
    return { ok: true, value: p.attrs[key], gain: p.attrs[key] - v, cost: c, ovr: ovr(p), cap: cp, archetype: p.archetype, archetypeChanged: !!arch, nickname: nick,
      total: totalAttrs(p.attrs), totalMax: built ? 0 : TOTAL_MAX, built: built };
  }

  var TRAIN_TEXT = {
    Finishing: ['Mikan drill and contact layups against pads.', 'Euro-steps and reverse finishes with both hands.', 'Dunk circuit: two-foot, one-foot, off the lob. Legs on fire.'],
    Shooting: ['Corner-three circuit: catch, set, splash. Repeat 200 times.', '300 elbow jumpers before lunch.', 'Free throws with the lights off. Coach swears it works.'],
    Playmaking: ['Two-ball dribble drill until the floor spins.', 'Film-and-feed: hitting cutters on the move.', 'Cone weaves, hesitations and no-look reps.'],
    Defence: ['Shell drill: slide, close out, contest. Slide again.', 'One-on-one lockdown reps against the starters.', 'Shot-blocking timing drills off the tossback.'],
    Rebounding: ['Box-out wars with the bigs. Elbows everywhere.', 'Tip drill on the glass until your fingers sting.', 'Weighted-vest jumps and outlet passes.']
  };
  function groupOf(key) { for (var g in ATTR_GROUPS) if (ATTR_GROUPS[g].indexOf(key) >= 0) return g; return null; }
  // v47 q (0..1, optional): how well the session went in the gym (actscene.js). Leaves XP and the breakthrough odds as
  // they were at 0.5, x0.5 at 0, x1.5 at 1
  function train(st, groupName, q) {
    var qm = q == null || !isFinite(+q) ? 1 : 0.5 + clamp(+q, 0, 1);
    var p = st.player, g = ATTR_GROUPS[groupName] ? groupName : groupOf(groupName);
    if (!g) return { ok: false, reason: 'Unknown group', text: 'Pick something to train.', xp: 0 };
    if (p.energy < 20) return { ok: false, reason: 'Too tired', text: 'Too tired to train. Rest up or play a game first.', xp: 0 };
    p.energy -= 20;
    var full = !hasBuild(p) && totalAttrs(p.attrs) >= TOTAL_MAX; // the attribute budget also stops training breakthroughs (older careers)
    var keys = full ? [] : ATTR_GROUPS[g].filter(function (k) { return p.attrs[k] < attrCap(p, k); });
    if (ATTR_KEYS.indexOf(groupName) >= 0 && keys.indexOf(groupName) >= 0) keys = [groupName];
    var xp = xpAmt(st, ri(st, 14, 22) * qm), up = null;
    if (keys.length) {
      var k = keys.slice().sort(function (a, b) { return p.attrs[a] - p.attrs[b]; })[chance(st, 0.6) ? 0 : ri(st, 0, keys.length - 1)];
      var v = p.attrs[k];
      if (chance(st, (v < 60 ? 0.4 : v < 75 ? 0.26 : 0.14) * qm * seasonPace(st))) { p.attrs[k] = v + 1; up = k; }
    }
    var lv = gainXP(st, xp);
    var text = pick(st, TRAIN_TEXT[g]) + ' +' + xp + ' XP' + (up ? '. Breakthrough! ' + ATTR_LABELS[up] + ' +1.' : full ? '. (Attribute limit reached: ' + TOTAL_MAX + '/' + TOTAL_MAX + ')' : '.');
    var arch = up ? refreshArchetype(st) : null, nick = up ? checkMyNickname(st) : null;
    var FOt = FOMod(); if (FOt && st.fo) FOt.onTrain(st);   // v24: the coach notices who works
    save(st);
    return { ok: true, text: text, xp: xp, statUp: !!up, attr: up, value: up ? p.attrs[up] : null, levelUp: lv, archetypeChanged: !!arch, limit: full, nickname: nick };
  }

  function restDay(st) {
    var p = st.player;
    p.energy = Math.min(100, p.energy + 60);
    var g = nextGame(st);
    if (!g) { save(st); return { text: 'You take a rest day. Energy +60.', result: null }; }
    var s = new GameSession(st, { sit: true });
    var end = s.simToEnd(), r = end.result;
    return { text: 'You rest up (+60 energy). ' + r.text,
      result: { us: r.us, them: r.them, win: r.win, myPts: 0, sat: true } };
  }

  var SHOP = [
    // v35: prices in real dollars (the store button became CITY; these stay for a future city shop)
    { id: 'drink', name: 'Energy Drink', desc: '+50 energy. Tastes like neon.', price: 500, kind: 'boost', icon: 'energy' },
    { id: 'spa', name: 'Recovery Spa', desc: 'Ice bath + massage. Energy to 100.', price: 2500, kind: 'boost', icon: 'energy' },
    { id: 'film', name: 'Film Session', desc: 'Study the tape. +1 skill point.', price: 40000, kind: 'boost', icon: 'play' },
    { id: 'camp', name: 'Trainer Camp', desc: 'A week with an elite trainer. +3 skill points.', price: 250000, kind: 'boost', icon: 'up' },
    { id: 'hype', name: 'Hype Reel', desc: 'A studio cuts a highlight video. +8 fame.', price: 150000, kind: 'boost', icon: 'star' },
    { id: 'band_coral', name: 'Coral Headband', desc: 'Style: a coral headband. Tap again to toggle.', price: 40, kind: 'style', icon: 'player', look: { headband: '#ff5a4e' } },
    { id: 'band_teal', name: 'Teal Headband', desc: 'Style: a teal headband. Tap again to toggle.', price: 40, kind: 'style', icon: 'player', look: { headband: '#2ec4b6' } },
    { id: 'gold_shoes', name: 'Gold Shoes', desc: 'Style: blinding gold sneakers. Tap again to toggle.', price: 15000, kind: 'style', icon: 'trophy', look: { shoes: '#ffd23f' } }
  ];
  var DEFAULT_LOOK = { headband: null, shoes: '#f4f1ff' };

  function buy(st, id) {
    var p = st.player, item = null;
    for (var i = 0; i < SHOP.length; i++) if (SHOP[i].id === id) item = SHOP[i];
    if (!item) return { ok: false, reason: 'Unknown item', text: 'That item is not in the shop.' };
    if (item.kind === 'style' && p.owned.indexOf(id) >= 0) { // owned: toggle equip for free
      var k = Object.keys(item.look)[0], on = p.look[k] === item.look[k];
      p.look[k] = on ? DEFAULT_LOOK[k] : item.look[k];
      save(st);
      return { ok: true, equipped: !on, text: (on ? 'Took off the ' : 'Equipped the ') + item.name + '.' };
    }
    if ((item.id === 'drink' || item.id === 'spa') && p.energy >= 100) return { ok: false, reason: 'Energy already full', text: 'You are already at full energy.' };
    if (item.id === 'hype' && p.fame >= 100) return { ok: false, reason: 'Fame maxed', text: 'Everyone already knows your name.' };
    var MnB = MoneyMod(); if (MnB) MnB.ensure(st);
    if ((p.cash || 0) < item.price) return { ok: false, reason: 'Not enough money', text: 'You need $' + Math.round(item.price - (p.cash || 0)).toLocaleString('en-US') + ' more.' };
    p.cash -= item.price;
    var text;
    switch (item.id) {
      case 'drink': p.energy = Math.min(100, p.energy + 50); text = 'Gulp. Energy +50!'; break;
      case 'spa': p.energy = 100; text = 'Fully recovered. Energy 100!'; break;
      case 'film': p.skillPoints += 1; text = 'You spot a tell in your defender\'s stance. +1 skill point.'; break;
      case 'camp': p.skillPoints += 3; text = 'Brutal week, big gains. +3 skill points.'; break;
      case 'hype': p.fame = Math.min(100, p.fame + 8); text = 'The reel goes viral. Fame +8.';
        addNews(st, p.name + '\'s highlight reel is everywhere this week'); break;
      default:
        p.owned.push(item.id);
        for (var lk in item.look) p.look[lk] = item.look[lk];
        text = 'New gear! ' + item.name + ' equipped.';
        if (item.id === 'gold_shoes') addNews(st, p.name + ' debuts blinding gold sneakers');
    }
    save(st);
    return { ok: true, text: text };
  }

  // ------------------------------------------------------------------ GameSession
  // Play-by-play phrase banks: {p} = shooter, {d} = defender, {ps}/{ds} possessive.
  var PH = {
    three: ['{p} buries a corner three', '{p} drills a step-back three', '{p} lets it fly from deep — splash', '{p} nails a three off the hand-off',
      '{p} pulls up in transition and hits from deep', '{p} cans one from way downtown', '{p} sinks a three right in {ds} face', '{p} drains a catch-and-shoot three'],
    lay: ['{p} scoops in a reverse layup', '{p} cuts backdoor for an easy layup', '{p} euro-steps around {d} and lays it in',
      '{p} kisses a layup high off the glass', '{p} slices through the lane for two', '{p} spins past {d} and finishes'],
    dunk: ['{p} throws down a two-hand slam', '{p} hammers home an alley-oop', '{p} slams home a putback', '{p} dunks all over {d}',
      '{p} catches the lob and flushes it', '{p} rises up and throws it down in traffic'],
    post: ['{p} drops in a hook over {d}', '{p} drop-steps {d} for an easy two', '{p} backs {d} down and banks it in', '{p} up-and-unders {d} on the block'],
    jumper: ['{p} hits a smooth baseline jumper', '{p} banks in a floater', '{p} rises and sinks the elbow jumper', '{p} knocks down a fadeaway',
      '{p} buries a pull-up over {d}', '{p} drains a turnaround from 15 feet'],
    ft2: ['{p} draws the foul and sinks both', '{p} gets hacked by {d} and cashes both free throws'],
    ft1: ['{p} splits a pair at the line', '{p} goes 1-for-2 at the stripe'],
    ft0: ['{p} bricks two free throws', '{p} leaves both free throws short'],
    miss3: ['{p} clanks a contested three', '{p} airballs from the corner', '{ps} three rims in and out', '{p} misfires from deep'],
    miss2: ['{ps} floater rolls off the rim', '{p} blows a wide-open layup', '{d} walls up {p} — no good', '{ps} jumper catches nothing but back iron'],
    block: ['{d} swats {p} into the stands', '{d} pins {ps} layup on the glass', '{d} sends {ps} shot back with interest'],
    tov: ['{d} picks {ps} pocket', '{p} throws it away', '{p} gets whistled for travelling', '{d} jumps the passing lane on {p}', '{p} steps out of bounds']
  };
  var YOU_PH = {
    three: ['you bury a catch-and-shoot three', 'you splash a three in transition', 'you drain a three off the swing pass'],
    lay: ['you slash to the rim for two', 'you finish through contact', 'you beat {d} off the dribble for a layup'],
    dunk: ['you throw down a dunk in transition', 'you catch the lob and slam it home'],
    post: ['you score over {d} on the block', 'you drop in a jump hook'],
    jumper: ['you hit a pull-up jumper over {d}', 'you knock down a mid-range shot'],
    ft2: ['you draw a foul on {d} and sink both'], ft1: ['you split a pair at the line'], ft0: ['you miss both at the line'],
    miss3: ['your three is off the mark', 'your corner three rims out'], miss2: ['your floater rims out', 'your jumper is short'],
    block: ['{d} blocks your layup'], tov: ['you lose the handle', '{d} strips you clean']
  };
  var MY_AST = [' off your feed', ' on your no-look pass', ' after your slick dish'];
  var MY_REB = ['; you clean up the glass', ' and you rip down the board', '; you snag the rebound', ' — you sky for the board'];

  // Option catalogue
  var OPT = {
    layup: { label: 'Drive & lay it in', attr: 'layup', base: 0.50, k: 0.008, pts: 2, timing: true, off: true, rim: true, foul: 0.22, blk: 0.35 },
    dunk: { label: 'Rise up & DUNK', attr: 'dunk', base: 0.55, k: 0.009, pts: 2, timing: true, off: true, rim: true, foul: 0.24, blk: 0.45 },
    post: { label: 'Post move', attr: 'inside', base: 0.48, k: 0.008, pts: 2, timing: true, off: true, rim: true, foul: 0.2, blk: 0.3 },
    mid: { label: 'Pull-up jumper', attr: 'mid', base: 0.44, k: 0.008, pts: 2, timing: true, off: true, foul: 0.06 },
    shoot3: { label: 'Shoot the three', attr: 'three', base: 0.36, k: 0.008, pts: 3, timing: true, off: true, foul: 0.04 },
    cross: { label: 'Crossover & attack', attr: 'dribble', base: 0.56, k: 0.008, pts: 0, timing: true, off: true },
    pass: { label: 'Pass', attr: 'pass', base: 0.50, k: 0.008, pts: 2, timing: false, off: true },
    ft: { label: 'Shoot (meter)', attr: 'ft', base: 0, k: 0, pts: 1, timing: true, off: true },
    ft_safe: { label: 'Routine stroke', attr: 'ft', base: 0, k: 0, pts: 1, timing: false, off: true },
    contest: { label: 'Contest the shot', attr: 'perD', base: 0.52, k: 0.008, timing: true },
    steal: { label: 'Go for the steal', attr: 'steal', base: 0.30, k: 0.008, timing: true },
    block: { label: 'Go for the block', attr: 'block', base: 0.32, k: 0.009, timing: true },
    charge: { label: 'Take the charge', attr: 'perD', base: 0.40, k: 0.006, timing: false },
    boxout: { label: 'Box out', attr: 'reb', base: 0.52, k: 0.007, timing: false },
    dive: { label: 'Dive for it', attr: 'hustle', base: 0.62, k: 0.008, timing: true, off: true }   // contract v8
  };
  // Offensive situations. opts: key -> odds modifier (rim = layup [+ dunk], pass2/pass3 = pass for 2 or 3)
  // w: weight by position, fav: attribute that makes the situation come up more for you, dunk: chance the dunk option shows
  var OFF_SITS = [
    { id: 'wing', w: { PG: 1, SG: 1.3, SF: 1.2, PF: 0.6, C: 0.3 }, fav: 'three', dunk: 0.35,
      texts: ['You catch it on the left wing, {d} a step late on the closeout…', 'Swing pass finds you on the right wing. {d} is flying at you…'],
      opts: { shoot3: 0.04, cross: 0, rim: 0, pass3: 0 } },
    { id: 'pnr', w: { PG: 1.6, SG: 1, SF: 0.7, PF: 0.4, C: 0.3 }, fav: 'pass', dunk: 0.4,
      texts: ['{t} sets a high screen for you. {d} goes under it…', 'Pick-and-roll up top with {t}. {d} switches onto you…'],
      opts: { mid: 0.05, shoot3: -0.02, rim: 0, pass2: 0.05 } },
    { id: 'break', w: { PG: 1, SG: 1, SF: 1, PF: 0.8, C: 0.6 }, fav: 'steal', dunk: 0.85,
      texts: ['{t} pokes it loose — you\'re out on the break with only {d} back!', 'Long outlet from {t}. It\'s you vs {d} in transition!'],
      opts: { rim: 0.08, pass2: 0.08, shoot3: -0.04 } },
    { id: 'post', w: { PG: 0.1, SG: 0.2, SF: 0.6, PF: 1.5, C: 1.9 }, fav: 'inside', dunk: 0.35,
      texts: ['You seal {d} on the low block and call for it…', 'Entry pass from {t} — you\'ve got {d} on your back in the post…'],
      opts: { post: 0.04, mid: -0.03, pass3: 0.02 } },
    { id: 'elbow', w: { PG: 0.6, SG: 0.8, SF: 1, PF: 1, C: 0.7 }, fav: 'mid',
      texts: ['You flash to the elbow. {d} is draped all over you…', 'You catch it at the elbow, {d} leaning on your hip…'],
      opts: { mid: 0.04, cross: -0.02, pass3: 0.02 } },
    { id: 'iso', w: { PG: 1.1, SG: 1.2, SF: 1, PF: 0.5, C: 0.3 }, fav: 'dribble', dunk: 0.3,
      texts: ['Shot clock winding down — 4 seconds. It\'s you against {d}.', 'Clear-out! The {team} spread the floor and give you {d} one-on-one.'],
      opts: { cross: 0, mid: -0.03, shoot3: -0.05, rim: -0.02 } },
    { id: 'corner', w: { PG: 0.7, SG: 1.2, SF: 1.2, PF: 0.8, C: 0.4 }, fav: 'three', dunk: 0.25,
      texts: ['Ball swings to you in the corner. {d} sprints out at you!', '{t} drives and kicks — you\'re open in the corner!'],
      opts: { shoot3: 0.06, rim: 0.02, pass2: 0 } },
    { id: 'lane', w: { PG: 1, SG: 1, SF: 1, PF: 1, C: 1.2 }, fav: 'layup', dunk: 0.95,
      texts: ['{d} gets caught on a screen — the lane opens up in front of you!', 'Backdoor cut! {t} spots you sneaking behind {d}…'],
      opts: { rim: 0.1, pass3: -0.02 } },
    { id: 'glass', w: { PG: 0.1, SG: 0.2, SF: 0.5, PF: 1.3, C: 1.7 }, fav: 'reb', dunk: 0.8,
      texts: ['{t} misses — and the rebound drops right into your hands under the rim!', 'You fight {d} for the offensive board and come up with it!'],
      opts: { rim: 0.06, post: 0.04, pass3: -0.02 } },
    // contract v8: a 50/50 ball. Comes up more for high-hustle players (see _pickSit)
    { id: 'loose', w: { PG: 0.4, SG: 0.4, SF: 0.45, PF: 0.45, C: 0.4 }, fav: 'hustle',
      texts: ['A deflection! The ball squirts loose near the sideline and {d} is diving for it…', 'Tipped pass! The ball is rolling free at half court, {d} closing fast…',
        'Wild rebound bounces off three sets of hands and hits the floor. {d} is going for it…'],
      opts: { dive: 0, pass2: -0.08 } }
  ];
  var SCRAMBLE_SIT = { id: 'scramble', dunk: 0.7, opts: { rim: 0.08, pass2: 0.06, shoot3: -0.03 } };
  var SHAKE_SIT = { id: 'shake', dunk: 0.8, opts: { rim: 0.12, mid: 0.12, shoot3: 0.08, pass3: 0.05 } };
  var STUCK_SIT = { id: 'stuck', opts: { mid: -0.05, shoot3: -0.07, pass3: -0.03 } };
  // Defensive situations. att: attacker attribute that drives their shot; perim: contest uses perD (else intD)
  var DEF_SITS = [
    { id: 'screen', w: { PG: 1.4, SG: 1.3, SF: 1, PF: 0.6, C: 0.4 }, perim: true, att: 'mid',
      texts: ['{o} attacks you off a high screen…', '{o} comes off a pin-down, ball in hand, eyes locked on you…'],
      opts: { contest: 0, steal: -0.02 } },
    { id: 'drive', w: { PG: 1, SG: 1, SF: 1, PF: 1, C: 1.2 }, perim: false, att: 'layup',
      texts: ['{o} blows by {t} and charges the rim — you\'re the last line!', '{o} gets a step on you and heads for the paint…'],
      opts: { block: 0, charge: 0, contest: -0.03 } },
    { id: 'post', w: { PG: 0.2, SG: 0.3, SF: 0.8, PF: 1.5, C: 1.8 }, perim: false, att: 'inside',
      texts: ['{o} backs you down on the low block…', '{o} seals you deep and calls for the ball…'],
      opts: { contest: 0.03, steal: -0.05, block: -0.04 } },
    { id: 'shot', w: { PG: 1.2, SG: 1.3, SF: 1.1, PF: 0.7, C: 0.4 }, perim: true, att: 'three', three: true,
      texts: ['{o} rises for a three from the top of the key!', '{o} curls off a screen for a catch-and-shoot three…'],
      opts: { contest: 0, boxout: 0 } },
    { id: 'break', w: { PG: 1, SG: 1, SF: 1, PF: 0.8, C: 0.7 }, perim: true, att: 'layup',
      texts: ['2-on-1 break coming at you! {o} pushes the ball…', 'Turnover! {o} is racing the other way and only you are back!'],
      opts: { steal: 0.04, contest: 0, block: -0.02 } },
    { id: 'iso', w: { PG: 1.2, SG: 1.2, SF: 1.1, PF: 0.6, C: 0.4 }, perim: true, att: 'dribble', star: true,
      texts: ['{o} isolates on you at the top of the key. The crowd rises…', 'Clear-out for {o}. It\'s you on an island…'],
      opts: { contest: 0, steal: -0.03, block: -0.04 } },
    { id: 'board', w: { PG: 0.2, SG: 0.3, SF: 0.7, PF: 1.4, C: 1.8 }, perim: false, att: 'reb',
      texts: ['{o} misses — the ball is loose off the rim and {o2} is crashing…', 'Shot goes up, clanks long. {o2} is fighting you for position…'],
      opts: { boxout: 0.04, block: -0.06 } }
  ];

  // contract v4 re-tune: built rookies start with a real spike (~74 in their best skill), so the neutral point of the
  // moment odds / meter sits a bit higher than in v3 (55 / 30)
  var ODDS_REF = 66, ZONE_REF = 41;
  // ... and a built rookie's OVR starts ~5 higher than v3's flat 47, so team strength and contract offers read the
  // user's OVR a few points lower than before
  var V4_OVR_SHIFT = 2;
  function timingBonus(t) {
    if (t == null) return 0;
    if (t >= 0.95) return 0.30;               // PERFECT
    if (t >= 0.6) return (t - 0.6) / 0.35 * 0.12; // GOOD
    return -(0.6 - t) / 0.6 * 0.25;           // early / late
  }
  // Optional helper for the UI: marker position (0..1) on a meter -> timing value 0..1 + label.
  function timingFor(m, pos) {
    if (!m || typeof pos !== 'number') return { timing: 0.6, label: 'GOOD' };
    var c = m.zoneStart + m.zoneWidth / 2, d = Math.abs(pos - c);
    if (d <= m.perfectWidth / 2) return { timing: 1, label: 'PERFECT' };
    if (d <= m.zoneWidth / 2) return { timing: 0.95 - 0.3 * (d - m.perfectWidth / 2) / Math.max(0.001, (m.zoneWidth - m.perfectWidth) / 2), label: 'GOOD' };
    return { timing: Math.max(0, 0.6 - (d - m.zoneWidth / 2) * 2.5), label: pos < c ? 'EARLY' : 'LATE' };
  }

  function canDunk(p) { return (p.attrs.dunk || 0) >= 55 || ((p.look && p.look.heightIn) || 0) >= 80; }
  // Shot share in the play-by-play (contract v5: natural star scoring). Driven by how well the player SCORES (best three
  // of layup/dunk/inside/mid/three, blended with OVR), not by OVR alone, so a defensive anchor doesn't out-score a
  // bucket getter; then capped per player (see capShares) so a star's nights cluster around 20-30 without 45-50 point
  // spikes or 6-point dips.
  function scoringRating(p) {
    var a = p.attrs || {}, v = ['layup', 'dunk', 'inside', 'mid', 'three'].map(function (k) { return +a[k] || 40; }).sort(function (x, y) { return y - x; });
    return 0.6 * (v[0] + v[1] + v[2]) / 3 + 0.4 * (skill(p) || 60);
  }
  // v26 (Shine): player tendencies (HR.Tend). The box-score sim leans on them too, so a simmed night looks like him
  var nodeTend;
  function TendMod() {
    if (typeof window !== 'undefined' && window.HR && window.HR.Tend) return window.HR.Tend;
    if (nodeTend === undefined) { try { nodeTend = typeof require === 'function' ? require('./tendencies.js') : null; } catch (e) { nodeTend = null; } }
    return nodeTend;
  }
  // v119 (Shine): badges and the Clutch Gene (badges.js)
  var nodeBadges = null;
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeBadges = require('./badges.js'); } catch (e) { nodeBadges = null; }
  function BadgeMod() { return (typeof window !== 'undefined' && window.HR && window.HR.Badges) || nodeBadges; }
  function badgeW(p) { var B = BadgeMod(); try { return B && p ? B.weights(p) : {}; } catch (e) { return {}; } }
  // what his badges add to a shot in a simmed game: the average of what they do over the looks he gets
  function badgeShot(p, k, w) {
    w = w || badgeW(p);
    var v = function (id) { return w[id] || 0; };
    return k === 'three' ? 0.009 * v('catch') + 0.007 * v('closeout') + 0.006 * v('corner') + 0.004 * v('range') + 0.005 * v('creator') + 0.004 * v('heat')
      : k === 'mid' ? 0.011 * v('creator') + 0.006 * v('closeout') + 0.004 * v('heat') : k === 'post' ? 0.022 * v('post') : 0.008 * v('acrobat') + 0.008 * v('poster') + 0.003 * v('heat');
  }
  function badgeStop(p, k) { var w = badgeW(p); return k === 'three' || k === 'mid' ? 0.008 * (w.artist || 0) : 0.014 * (w.rim || 0); }
  var GENE_SHOT = 0.05, GENE_FT = 0.04;   // what the gene is worth on a shot, and at the line, with the game on it
  function tendOf(p) { var T = TendMod(); try { return T && p ? T.of(p) : null; } catch (e) { return null; } }
  function tLean(p, k) { var T = TendMod(), t = tendOf(p); return T && t ? T.lean(t[k], k) : 0; }
  function tMul(p, k, lo, hi) { var l = tLean(p, k); return l < 0 ? 1 + (1 - lo) * l : 1 + (hi - 1) * l; }
  // a player who loves the iso takes a bigger share of the shots; a pass-first one a smaller one
  // Shots (Shine): "minutes should always be what primarily affects a player's stats, with the offensive scheme and roster
  // influencing second". A man's share of his team's shots is his minutes, times his role in the scheme (the coaching
  // brain's plan.use), times how good a scorer he is. A good scorer takes more (USAGE_UP); a poor one still gets most of
  // the looks his minutes and his role bring (USAGE_DOWN is gentle), so nobody who plays is left out of the offense.
  var USAGE_UP = 30, USAGE_DOWN = 70;
  function usage(p) { var d = scoringRating(p) - 72; return Math.exp(d / (d > 0 ? USAGE_UP : USAGE_DOWN)) * tMul(p, 'iso', 0.88, 1.15) * tMul(p, 'share', 1.06, 0.9); }
  function shotRate(p, plan) { return usage(p) * (plan && plan.use ? (plan.use[p.id] || 1) : 1); }
  var SHARE_CAP = 0.25, SHARE_CAP_ISO = 0.29, CAP_K = 0.76;   // CAP_K (v164): teams score more now, and it is the men around the stars who got the difference
  // v9.2: the cap is personal: an elite scorer may take a bigger share of the shots than a good one on a weak team
  // and a three-level scorer (handle + rim + jumper) carries more of the load than a pure shooter
  function shareCap(x, cap) {
    if (!x || !x.pl || !x.pl.attrs) return cap;
    var a = x.pl.attrs, all = ((a.dribble || 50) - 75) * 0.002 + (Math.max(a.layup || 40, a.dunk || 40) - 75) * 0.002;
    cap *= CAP_K; return clamp(cap + (scoringRating(x.pl) - 88) * 0.005 + all, cap - 0.07, cap + 0.025);
  }
  function capShares(list, cap) {
    for (var it = 0; it < 3; it++) {
      var tot = 0; list.forEach(function (x) { tot += x.w; });
      list.forEach(function (x) { var c = shareCap(x, cap); if (x.w > c * tot) x.w = c / (1 - c) * (tot - x.w); });
    }
    return list;
  }
  // ---- v139 stars together (Shine: "super teams should be super, they shouldn't make players suck to assimilate"), v140
  // ("a super team retains the super with the ball being distributed accordingly ... if you're a star you star"). There is no
  // first, second and third option: every star comes in with the shots he would take on a team of his own (want), the men
  // around them with the ones they get here, and the ball is split by that. Three equal scorers get the same; a better one,
  // or one who lives for the iso, gets more; one who does more for the team at the other end gets a little less.
  // What a star gives up isn't lost: it goes into his job on this team (coach.js starJobs, JOB_DOES) and into better shots.
  //  sp      how much of a star scorer he is, times the part of the game he plays
  //  crowd   star scorers next to the first one, 0 to 1: how much of all this applies
  //  freed   the part of his own offence he doesn't have here (0 to FREE_HI). v164: and with a third star on the floor nobody has to carry the scoring (THIRD)
  //  help    star scorers on the floor with him beyond what a team usually has (HELP_PAR): the defence can't leave them
  // list: [{ pl, min, w: his minutes x shotRate }], everybody who plays, you too. Sets w (the new weight), freed, help and job.
  var CAST_K = 1.05, CAST_GIVE = 0.17, EVEN = 0.92, THIRD = 0.15, JOB_LEAN = 0.1, FREE_HI = 0.4, ALONE_CAP = 0.27, LOOKS = 0.36, HELP_PAR = 0.8;
  function starPow(p) { return clamp((scoringRating(p) - 82) / 10, 0, 1.2); }   // (coach.js reads it the same way)
  function shareOut(list, cap, plan) {
    var top = 0, all = 0, tot = 0, min = 0, sum = 0;
    list.forEach(function (x) { min += x.min; });
    list.forEach(function (x) {
      x.on = Math.min(1.1, x.min / 35 * 240 / Math.max(1, min)); x.sp = starPow(x.pl) * x.on; all += x.sp; top = Math.max(top, x.sp);   // on: his part of the game, 1 for a starter's 35 of 48
      x.job = plan && plan.jobs && plan.jobs[x.pl.id] || null;
    });
    capShares(list, cap);
    var crowd = clamp(all - top, 0, 1), cast = clamp(CAST_K - CAST_GIVE * (all - top), 0.5, 1);   // cast: the more stars, the more the others leave the shooting to them
    if (crowd > 0) {
      list.forEach(function (x) { tot += x.w; });
      list.forEach(function (x) {
        var taste = Math.sqrt(tMul(x.pl, 'iso', 0.88, 1.15) * tMul(x.pl, 'share', 1.06, 0.9)) * Math.exp(JOB_LEAN * (x.job ? x.job.lean : 0)), s = Math.max(x.job ? 0.85 : 0, Math.min(1, starPow(x.pl) * 1.6));
        x.want = cast * x.w / tot * (1 - s) + shareCap(x, ALONE_CAP) * x.on * taste * s; sum += x.want;
      });
      list.forEach(function (x) { x.w = tot * (x.w / tot * (1 - crowd) + x.want / sum * crowd); });
    }
    for (var i = 0; i < 2; i++) {   // however many stars there are, a man on the floor gets a look now and then (LOOKS: this part of an even share)
      tot = 0; list.forEach(function (x) { tot += x.w; });
      list.forEach(function (x) { x.w = Math.max(x.w, LOOKS * x.min / Math.max(1, min) * tot); });
    }
    tot = 0; list.forEach(function (x) { tot += x.w; });
    list.forEach(function (x) {
      x.freed = tot > 0 && x.sp > 0 ? clamp(1 - x.w / tot / (shareCap(x, ALONE_CAP) * x.on) + THIRD * clamp(all - top - 0.7, 0, 1), 0, FREE_HI) * Math.min(1, x.sp * 1.5) : 0;
      x.help = Math.max(0, all - x.sp - HELP_PAR);
    });
    // v164 (Shine: "make it so their production drops to like 15"): the ball moves a little more than the pecking order says (EVEN: 1 is the order as it stands)
    var ev = 0; tot = 0; list.forEach(function (x) { tot += x.w; }); list.forEach(function (x) { if (x.min > 0) { x.w = x.min * Math.pow(x.w / x.min, EVEN); ev += x.w; } }); if (ev > 0) list.forEach(function (x) { x.w *= tot / ev; });
    return list;
  }

  function trustOvr(p) { var F = FOMod(); return eyeOvr(p) + (F && F.trustEdge ? F.trustEdge(p) : 0); }   // v24: coaches lean toward players they trust
  function startersOf(roster, skipPos) {
    var used = {}, out = [];
    POSITIONS.forEach(function (pos) {
      if (pos === skipPos) { out.push(null); return; }
      var best = null;
      roster.forEach(function (p) { if (!used[p.id] && p.pos === pos && (!best || trustOvr(p) > trustOvr(best))) best = p; });
      if (!best) roster.forEach(function (p) { if (!used[p.id] && (!best || trustOvr(p) > trustOvr(best))) best = p; });
      if (best) used[best.id] = 1;
      out.push(best);
    });
    return out;
  }

  // ---- Minutes (Shine): "each position should have a player playing it for 48 minutes, 240 minutes total, when one's
  // off the other's on." Every position has a starter and a backup, and the two of them share the whole game. A third
  // man only gets in to mop up a blowout. That is the whole rotation: ten men, five positions, 48 minutes each.
  //  - The depth chart: the starters as picked. Then the bench, best man first: he takes the backup job at his own
  //    position, or at the position next to it when his own is taken. Jobs still open go to the best men left, nearest
  //    position first. The third string is filled the same way from whoever remains.
  //  - The split: the starter plays about two thirds of the game, more when the drop to his backup is big and less
  //    when it is small (half the game to SHARE_HI of it). The backup plays every minute the starter sits.
  //  - You: your minutes are your coach's call (myMinutes); your backup plays the rest.
  var STARTER_SHARE = 0.67, GAP_PAR = 8, GAP_SHARE = 0.0065, SHARE_LO = 0.5, SHARE_HI = 0.78, MOP_UP = 18, PO_SHARE = 0.05;
  function depthChart(list, starters) {
    var used = {}, ch = { start: [], back: [], third: [] }, i;
    for (i = 0; i < 5; i++) { ch.start.push(starters[i] || null); ch.back.push(null); ch.third.push(null); if (starters[i]) used[starters[i].id] = 1; }
    var bench = list.filter(function (x) { return x && !used[x.id]; }).sort(function (a, b) { return trustOvr(b) - trustOvr(a); });
    var q = function (x) { return x ? trustOvr(x) : 0; };
    var seat = function (row, above, x, reach) {
      var pi = POSITIONS.indexOf(apos(x)), best = -1, bd = 99;
      for (var k = 0; k < 5; k++) {
        var d = Math.abs(k - pi);
        if (row[k] || d > reach) continue;
        if (d < bd || (d === bd && q(above[k]) < q(above[best]))) { bd = d; best = k; }   // two jobs as near: the one behind the weaker man
      }
      if (best >= 0) { row[best] = x; used[x.id] = 1; }
    };
    [[ch.back, ch.start], [ch.third, ch.back]].forEach(function (r) {
      [1, 4].forEach(function (reach) { bench.forEach(function (x) { if (!used[x.id]) seat(r[0], r[1], x, reach); }); });
    });
    return ch;
  }
  // one game's minutes: { mins {id: minutes}, chart }. G: minutes at each position (48, five more per overtime).
  // st null: the plan before the game (no night-to-night wobble, no blowout).
  function rotation(st, list, starters, G, meMin, margin, known, big) {   // big (v164): the playoffs. The coach leans on his starters
    var ch = depthChart(list, starters), mins = {}, i;
    list.forEach(function (x) { mins[x.id] = 0; });
    for (i = 0; i < 5; i++) {
      var s = ch.start[i], b = ch.back[i];
      if (!s || !b) { if (s || b) mins[(s || b).id] = G; continue; }
      var m = s.isMe ? meMin : G * clamp(STARTER_SHARE + (trustOvr(s) - trustOvr(b) - GAP_PAR) * GAP_SHARE + (st ? gauss(st) * 0.03 : 0) + (big ? PO_SHARE : 0), SHARE_LO, SHARE_HI + (big ? PO_SHARE : 0));
      m = clamp(Math.round(m), 0, G);
      mins[s.id] = m; mins[b.id] = G - m;
    }
    if (!st) return { mins: mins, chart: ch };
    // x comes in at position i for n minutes, for the starter (for the backup when the starter is you or him)
    var sub = function (i, x, n) {
      var s = ch.start[i], out = s && !s.isMe && s !== x ? s : ch.back[i];
      if (!out || out === x || out.isMe) return;
      n = Math.min(n, mins[out.id]); mins[out.id] -= n; mins[x.id] += n;
    };
    if (margin >= MOP_UP) for (i = 0; i < 5; i++) if (ch.third[i] && !(ch.start[i] && ch.start[i].isMe)) sub(i, ch.third[i], ri(st, 3, 9));   // a blowout: the starters sit early
    // your game: whoever the play-by-play gave points to was on the floor for them
    if (known) list.forEach(function (x) {
      var k = known[x.id] || 0, need = Math.round(4 + k * 0.8);
      if (x.isMe || k <= 0 || mins[x.id] >= Math.min(need, 12)) return;
      var at = Math.max(ch.start.indexOf(x), ch.back.indexOf(x), ch.third.indexOf(x));
      sub(at >= 0 ? at : POSITIONS.indexOf(apos(x)), x, need - mins[x.id]);
    });
    return { mins: mins, chart: ch };
  }

  function myRole(st) {   // v24: the head coach decides your role (ability first, trust on top); before: the contract's role
    var F = FOMod();
    if (F && st.fo) { try { return F.myRole(st); } catch (e) { /* fall through */ } }
    return (st.player.contract && st.player.contract.role) || 'Starter';
  }
  function buildPlan(st, sat) {
    var role = myRole(st), FOb = FOMod(), callMe = FOb && st.fo && !sat ? FOb.clutchCall(st) : 1;
    var M = sat ? 0 : 11 + pick(st, [-1, 0, 0, 1, 1, 2]) + (role === 'Star' ? 1 : role === 'Bench' ? -1 : 0);
    var nonClutch = Math.max(0, M - 1), nOff = Math.round(nonClutch * 0.64), kinds = [], i, q;
    for (i = 0; i < nonClutch; i++) kinds.push(i < nOff ? 'offense' : 'defense');
    shuffle(st, kinds);
    var perQ = [0, 0, 0, 0], qs = shuffle(st, [0, 1, 2, 3]);
    for (i = 0; i < nonClutch; i++) perQ[i < 4 * Math.floor(nonClutch / 4) ? i % 4 : qs[i % 4]]++;
    var plan = [];
    for (q = 0; q < 4; q++) {
      var slots = [], n = ri(st, 11, 13) + (sat ? 3 : 0);
      for (i = 0; i < n; i++) slots.push({ t: 'play' });
      for (i = 0; i < perQ[q]; i++) {
        var mo = { t: 'moment', kind: kinds.pop() };
        for (var tries = 0; tries < 40; tries++) {
          var at = ri(st, 1, slots.length);
          if ((slots[at - 1] && slots[at - 1].t === 'moment') || (slots[at] && slots[at].t === 'moment')) continue;
          slots.splice(at, 0, mo); mo = null; break;
        }
        if (mo) slots.push(mo);
      }
      var myLast = q === 3 && !sat && (callMe >= 1 || chance(st, callMe));   // v24: a coach who doesn't trust you draws it up for someone else
      if (myLast) slots.push({ t: 'moment', clutch: true });
      var lastDur = myLast ? ri(st, 7, 18) : 0, ws = [], tot = 0;
      for (i = 0; i < slots.length - (lastDur ? 1 : 0); i++) { var w = 0.7 + rnd(st) * 0.6; ws.push(w); tot += w; }
      var rem = 720;
      for (i = 0; i < slots.length; i++) {
        var dur = (lastDur && i === slots.length - 1) ? lastDur : Math.round(ws[i] / tot * (720 - lastDur));
        slots[i].dur = dur; rem = Math.max(0, rem - dur); slots[i].end = rem;
      }
      slots[slots.length - 1].end = 0;
      plan.push(slots);
    }
    plan[0][0].tip = true;
    return plan;
  }

  function GameSession(state, opts) {
    opts = opts || {};
    var g = nextGame(state);
    if (!g) throw new Error('No game scheduled');
    var p = state.player;
    this.state = state;
    this.sat = !!opts.sit;
    this.my = myTeam(state); this.opp = g.opp; this.home = g.home; this.label = g.label; this.week = g.week;
    this.key = state.season + ':' + state.phase + ':' + g.week;
    this.playoff = state.phase === 'playoffs';
    leagueBefore(state);   // v32: tonight's DYNAMITE and the day's Tweeter happen whether or not anybody looked
    this.score = { us: 0, them: 0 }; this.quarter = 1; this.clock = '12:00';
    this.myLine = { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 };
    this.energy = p.energy;
    // v88 (Shine): a late night with somebody who's good for you carries into the next game, and only that one
    var gl = this.glow = state.glow && state.glow.k === this.key && !this.sat ? state.glow : null; if (gl) this.energy = Math.min(120, p.energy + gl.e);
    this.momentum = 0; this.pending = null; this.done = null; this.slot = 0; this.momentsPlayed = 0; this.log = [];
    this.ovr = mySkill(state);   // v138: the game is played with your ratings
    this.usRating = this.my.rating + (this.sat ? -2 : this.ovr <= 70 ? (this.ovr - 54 - V4_OVR_SHIFT) * 0.3 : (16 - V4_OVR_SHIFT) * 0.3 + (this.ovr - 70) * 0.12);
    this.toolD = teamTools(this.my) - teamTools(this.opp) + (this.sat ? 0 : ToolsMod().edge(myTools(p)) * 0.2) + teamBadges(this.my) - teamBadges(this.opp);   // v107, v119
    this.box = {}; this._seen = {};
    this.me = { id: 'me', isMe: true, name: p.name, pos: p.position, attrs: p.attrs, look: p.look, ovr: ovr(p), ib: p.ib || 0, eye: p.eye || 0, itg: p.itg, number: p.number,
      traits: p.traits || makeTraits('normal'), age: p.age, ath: myTools(p).ath, iq: p.iq, tendOv: p.tendOv || undefined, gene: !!p.gene };   // v26: your hand-set tendencies (when the game plays for you)
    if (gl) { this.me.traits = Object.assign({}, this.me.traits, { composure: clamp(trait(this.me, 'composure') + gl.c, TRAIT_MIN, TRAIT_MAX) }); this.me.glow = { e: gl.e, c: gl.c }; }
    // lineups & rotations
    var usStart = startersOf(this.my.roster, this.sat ? null : p.position), themStart = startersOf(playing(state, this.opp).roster, null), self = this;
    if (!this.sat) usStart[POSITIONS.indexOf(p.position)] = this.me;
    this.lu = { us: usStart, them: themStart };
    var myList = teamRoster(state, this.my.id), starMap = {};
    myList.forEach(function (x) { starMap[x.id] = x; });
    var pub = function (x, mine) {
      var src = mine ? (starMap[x.id] || x) : x;
      return { id: x.id, name: x.name, number: x.number, pos: x.pos, look: x.look, isMe: !!x.isMe, star: !!src.star,
        superstar: !!src.superstar, ovr: x.ovr, nickname: x.nickname || null, archetype: (src.archetype && src.archetype.name) || '' };
    };
    this.lineups = { us: usStart.map(function (x) { return pub(x, true); }), them: themStart.map(function (x) { return pub(x, false); }) };
    // the coaching brain: each side's game plan decides who gets the touches (stars first, then roles)
    this.gplan = { us: teamPlan(state, this.my), them: teamPlan(state, this.opp) };
    var C = CoachMod();
    this.fitD = C ? C.fitBonus(this.gplan.us) - C.fitBonus(this.gplan.them) : 0;
    this.scout = { us: this.gplan.us ? this.gplan.us.view : null, them: this.gplan.them ? this.gplan.them.view : null };
    // who gets the looks: every man in tonight's rotation, by his minutes, his role in the plan and his scoring (shotRate)
    this.meMin = this.sat ? 0 : myMinutes(state, 0);
    var rot = function (team, start, plan, mine) {
      var list = team.roster.slice(); if (mine && !self.sat) list.push(self.me);
      var R = rotation(null, list, start, 48, self.meMin, 0, null, self.playoff), cap = plan ? plan.cap : coachStyle(team).star ? SHARE_CAP_ISO : SHARE_CAP;
      var rate = function (x) { return plan ? shotRate(x, plan) : usage(x) * (x === team.roster[0] && coachStyle(team).star ? coachStyle(team).star : 1); };
      var main = shareOut(list.filter(function (x) { return R.mins[x.id] > 0; }).map(function (x) { return { pl: x, min: R.mins[x.id], w: rate(x) * R.mins[x.id] }; }), cap, plan), freed = {}, share = {}; main.forEach(function (x) { if (x.freed > 0) freed[x.pl.id] = x.freed; share[x.pl.id] = x.w / x.min; }); main = main.filter(function (x) { return !x.pl.isMe; });
      // a blowout's last minutes belong to the reserves (the box score sits the starters then, too)
      var mop = R.chart.back.concat(R.chart.third).filter(function (x) { return x && !x.isMe; }).map(function (x) { return { pl: x, w: rate(x) }; });
      // the same plan for a game played live (match.js line changes): each starter, his backup, his minutes of the 48
      var rows = R.chart.start.map(function (x, i) { return x ? { start: x, back: R.chart.back[i], min: R.mins[x.id] } : null; });
      return { main: main, mop: mop, rows: rows, plan: plan && Object.assign({}, plan, { freed: freed, share: share }) };   // (for a game played live. freed: what the stars put into their jobs, share: how often each man should shoot)
    };
    var rU = rot(this.my, usStart, this.gplan.us, true), rT = rot(this.opp, themStart, this.gplan.them, false);
    this.gplan = { us: rU.plan, them: rT.plan };
    this.rot = { us: rU.main, them: rT.main }; this.mop = { us: rU.mop, them: rT.mop }; this.liveRot = { us: rU.rows, them: rT.rows };
    this.paceStep = 1.85 * (coachStyle(this.my).pace * planPace(state, this.my) + coachStyle(this.opp).pace * planPace(state, this.opp)) / 2;
    this.plan = buildPlan(state, this.sat);
    void self;
  }
  var GP = GameSession.prototype;

  GP._name = function (pl, side) {
    if (!pl) return 'somebody';
    var st = this.state;
    if (!this._seen[pl.id]) {
      this._seen[pl.id] = 1;
      if (pl.superstar && pl.nickname && chance(st, 0.5)) return pl.first + " '" + pl.nickname + "' " + pl.last;
      return pl.name;
    }
    if (pl.superstar && pl.nickname && chance(st, 0.25)) return pl.nickname;
    var s = pl.last || sur(pl.name);
    if (side === 'them' && chance(st, 0.3)) return 'the ' + poss(this.opp.name) + ' ' + s;
    return s;
  };
  GP._pickShooter = function (side) {
    var mop = this.quarter >= 4 && (this._clockSec || 720) <= 360 && Math.abs(this.score.us - this.score.them) >= MOP_UP && this.mop && this.mop[side].length;
    var st = this.state, list = mop ? this.mop[side] : this.rot[side], last = this['_last' + side], pl, self = this, tot = 0;
    // the further a player runs ahead of his usual share of the team's points tonight, the more the defence looks for him. v164: only a
    // little, and every man brings his own night (`_nightOf`, as in the games around the league): somebody can go off, for you and against you
    list.forEach(function (x) { tot += x.w; });
    var teamPts = side === 'us' ? this.score.us - this.myLine.pts : this.score.them;
    var plan = this.gplan && this.gplan[side], clutch = this._clutch(), big = this._bigMoment(side);
    var C = CoachMod(), floor = this.lu[side], iso = !!(C && C.isoKeep && plan);
    var wf = function (x) {
      var b = self.box[x.pl.id], dev = (b ? b.pts : 0) - teamPts * x.w / Math.max(0.01, tot);
      var cm = clutch && plan ? (x.pl.id === plan.goTo ? 1.8 : x.pl.id === plan.coStar ? 1.35 : 1) : 1;
      if (clutch) cm *= clamp(1 + (clutchMind(x.pl) - 50) / 120, 0.75, 1.4);   // v8: the calm want the ball late
      if (clutch && badgeW(x.pl).gene) cm *= 1.5;                               // v119: and so does the man with the gene
      if (big) cm *= 1 + 0.5 * tunnel(x.pl);                                    // v8: tunnel vision, he wants it too
      if (iso) cm *= C.isoKeep(plan, floor, x.pl);                               // v10: an iso engine keeps it (compassion)
      return x.w * self._nightOf(x.pl).use * clamp(1 - dev / 45, 0.6, 1.4) * cm;
    };
    for (var k = 0; k < 3; k++) { pl = wpick(st, list, wf).pl; if (pl !== last) break; }
    this['_last' + side] = pl;
    return pl;
  };
  // v164: how aggressive he is tonight and how the ball feels, with the confidence and the year he brings along (handOf)
  GP._nightOf = function (pl) {
    var N = this._nights || (this._nights = {}), st = this.state; if (pl.isMe) return { use: 1, hand: 0 };
    return N[pl.id] || (N[pl.id] = { use: Math.exp(gauss(st) * NIGHT_USE * 1.6), hand: handOf(st, pl) + gauss(st) * NIGHT_HAND * 1.5 });
  };
  GP._clutch = function () { // last ~3.5 minutes of a close fourth quarter
    return this.quarter >= 4 && (this._clockSec || 720) <= 210 && Math.abs(this.score.us - this.score.them) <= 6;
  };
  // contract v8 — how much the moment weighs: clutch time 1, any playoff possession 0.4, clutch in the playoffs 1.3
  GP._pressure = function (clutch) { var c = clutch ? 1 : 0; return this.playoff ? (c ? 1.3 : 0.4) : c; };
  // a big moment for one side: clutch time, or trailing in the last 6 minutes (when tunnel vision kicks in)
  GP._bigMoment = function (side) {
    var d = side === 'us' ? this.score.us - this.score.them : this.score.them - this.score.us;
    return this._clutch() || (this.quarter >= 4 && (this._clockSec || 720) <= 360 && d < 0);
  };
  // your fatigue multiplier: compassion pushes through tiredness (0.3 = barely feel it, 1.4 = it hits hard)
  GP._fatigue = function () { return clamp(1 - (trait(this.me, 'compassion') - 50) / 60, 0.3, 1.4); };
  // your tunnel vision in this moment (clutch or exhausted)
  GP._tv = function () { return this.sat ? 0 : (this._mc || this.energy < 40) ? tunnel(this.me) : 0; };
  function avgTrait(list, k) { var s = 0, n = 0; list.forEach(function (x) { if (x) { s += trait(x, k); n++; } }); return n ? s / n : 50; }
  GP._defender = function (side, shooter) { // defender from the other team's lineup (never YOU — those lines are written separately)
    var lu = this.lu[side === 'us' ? 'them' : 'us'], i = POSITIONS.indexOf(shooter && shooter.pos), d = i >= 0 ? lu[i] : null;
    if (!d || d.isMe) {
      var c = lu.filter(function (x) { return x && !x.isMe; });
      d = pick(this.state, c);
    }
    return d;
  };
  GP._credit = function (pl, pts) {
    if (!pl || !pts) return;
    var b = this.box[pl.id] || (this.box[pl.id] = { pts: 0, name: pl.name, pl: pl });
    b.pts += pts;
  };
  GP._eff = function (side) {
    if (this.gelD == null) { var LP = leaguePar(this.state); this.gelD = (gelOf(this.my, this.state, LP) - gelOf(this.opp, this.state, LP) + (beliefOf(this.state, this.my) - beliefOf(this.state, this.opp)) * BELIEF) / EDGE_K; }   // v164: teams that have been together, and teams that believe
    var d = (this.usRating + this.toolD + this.gelD - this.opp.rating) * 0.0035, homeB = 0.015 * (this.playoff ? HOME_PO : 1);
    var lead = this.score.us - this.score.them, g = Math.abs(lead) > 10 ? Math.min(0.3, (Math.abs(lead) - 10) * 0.02) : 0;
    var f = side === 'us' ? 1 + d + this.momentum + (this.home ? homeB : 0) : 1 - d - this.momentum * 0.5 + (this.home ? 0 : homeB);
    if (g) f += ((side === 'us') === (lead > 0)) ? -g : g * 0.6;
    var el = ((this.quarter - 1) * 720 + (720 - (this._clockSec || 0))) / 2880;
    if (el > 0.2 && (side === 'us' ? this.score.us : this.score.them) < el * 78) f += 0.1;
    return f;
  };

  GP._poss = function (side, saved) {
    var st = this.state, f = this._eff(side), offT = side === 'us' ? this.my : this.opp, cs = coachStyle(offT);
    var plan = this.gplan && this.gplan[side], C = CoachMod(), clutch = this._clutch();
    // your share of the background plays follows your role in the game plan (go-to star > role player > defender)
    var myRole = side === 'us' && plan ? plan.roles.me : null;
    var myUse = myRole === 'star' ? (clutch ? 2.2 : 1.35) : myRole === 'costar' ? (clutch ? 1.6 : 1.2) : myRole === 'scorer' || myRole === 'sixth' ? 1.15
      : myRole === 'stopper' || myRole === 'anchor' || myRole === 'board' ? 0.75 : 1;
    var me = side === 'us' && !this.sat && chance(st, clamp((0.03 + (this.ovr - 45 - 5) * 0.0045) * myUse, 0.03, 0.22));
    var sh = me ? this.me : this._pickShooter(side), dp = this._defender(side, sh), a = sh.attrs, da = dp ? dp.attrs : {};
    // the coach's play call for this trip (who it is drawn up for, how it gets them the shot, who sets it up)
    var call = plan && C ? C.call(plan, sh, { R: function () { return rnd(st); }, floor: this.lu[side], clutch: clutch }) : null;
    var exec = call ? 0.75 + clamp(((offT.coach && offT.coach.rating) || 74) - 60, 0, 32) / 80 : 0, q = call ? call.q * exec - 0.028 : 0;
    var mix = call && call.shot;
    // contract v8 intangibles: composure under pressure, compassion's legs in the 4th, tunnel vision in big moments
    var mind = (clutchMind(sh) - 50) * 0.0012 * this._pressure(clutch);
    var legs = this.quarter >= 4 ? (trait(sh, 'compassion') - 50) * 0.0005 : 0;
    var tv = this._bigMoment(side) ? tunnel(sh) : 0;
    var bg = badgeW(sh); q += this._nightOf(sh).hand + mind + legs - 0.03 * tv + (clutch && bg.gene ? GENE_SHOT : 0);   // v119 the gene: on top of composure, never part of it
    var pFT = 0.075 + Math.max(0, a.layup - 65) * 0.001 + (mix && mix.rim ? mix.rim * 0.02 : 0), pTov = clamp(0.06 - (a.dribble + a.pass - 120) * 0.0004, 0.025, 0.09);
    var p3 = mix ? clamp((mix.three || 0) + cs.three * 0.5, 0, 0.95) : clamp(0.31 + (a.three - 65) * 0.009 - (a.inside - 65) * 0.003 + cs.three, 0.03, 0.62);
    if (tv) p3 = clamp(p3 + 0.08 * tv, 0, 0.95);
    var r = rnd(st), pts = 0, kind, shotK = null, myBlk = false;
    if (r < pFT) {
      var pf = clamp(0.56 + (a.ft - 50) * 0.007 + (clutch && bg.gene ? GENE_FT : 0), 0.45, 0.95);
      pts = (chance(st, pf) ? 1 : 0) + (chance(st, pf) ? 1 : 0); kind = 'ft' + pts;
    } else if (r < pFT + (1 - pFT - pTov) * p3) {
      shotK = 'three';
      if (chance(st, 0.365 * f * (1 + (a.three - 70) * 0.005) - ((da.perD || 65) - 65) * 0.001 + q + badgeShot(sh, 'three', bg) - badgeStop(dp, 'three'))) { pts = 3; kind = 'three'; } else kind = 'miss3';
    } else if (r < 1 - pTov) {
      var rimA = Math.max(a.layup, a.dunk, a.inside), rim, postK = false;
      if (mix) {
        var mm = mix.mid || 0, rr = mix.rim || 0, pp = mix.post || 0, two = mm + rr + pp, x2 = rnd(st) * (two || 1);
        if (!two) rim = chance(st, clamp(0.5 + (rimA - a.mid) * 0.012, 0.15, 0.9));
        else if (x2 < mm) rim = false; else { rim = true; postK = x2 >= mm + rr; }
        if (postK) rimA = a.inside; else if (rim) rimA = Math.max(a.layup, a.dunk);
      } else rim = chance(st, clamp(0.5 + (rimA - a.mid) * 0.012, 0.15, 0.9));
      shotK = rim ? (postK ? 'post' : 'rim') : 'mid';
      var pr = rim ? 0.55 * f * (1 + (rimA - 70) * 0.004) - ((da.intD || 65) - 65) * 0.001 : 0.48 * f * (1 + (a.mid - 70) * 0.004) - ((da.perD || 65) - 65) * 0.001;
      pr += badgeShot(sh, shotK, bg) - badgeStop(dp, shotK);
      if (chance(st, pr + q)) {
        pts = 2;
        if (!rim) kind = 'jumper';
        else if (postK) kind = canDunk(sh) && chance(st, 0.12) ? 'dunk' : 'post';
        else if (canDunk(sh) && chance(st, clamp((a.dunk - 45) / 60 + (call && (call.id === 'roll' || call.id === 'putback' || call.id === 'cut') ? 0.2 : 0), 0.08, 0.85))) kind = 'dunk';
        else if (!call && a.inside > a.layup + 3 && (sh.pos === 'PF' || sh.pos === 'C')) kind = 'post';
        else kind = 'lay';
      } else {
        // v106: your blocks in the plays around you follow the rule everybody's do (blkRate): a part of the twos they take
        // while you are on the floor. A block is a miss, so it comes out of their misses and the score stays what it was.
        // (BLK_PBP: these plays hold a few more twos than a box score does, and your big moments add blocks of their own)
        myBlk = side === 'them' && !this.sat && chance(st, clamp(BLK_PBP * blkRate(this.me) * (this.meMin || 0) / 48 / Math.max(0.1, 1 - pr - q), 0, 1));
        kind = myBlk || (rim && dp && chance(st, clamp((da.block - 40) / 120, 0.05, 0.45))) ? 'block' : 'miss2';
      }
    } else kind = 'tov';
    // contract v8 hustle: the offence saves loose balls and crashes the glass; the defence's hustle fights it
    var offL = this.lu[side].filter(Boolean), defL = this.lu[side === 'us' ? 'them' : 'us'].filter(Boolean);
    if (this.sat && side === 'us') offL = offL.filter(function (x) { return !x.isMe; });
    var hd = avgTrait(offL, 'hustle') - avgTrait(defL, 'hustle'), self_ = this;
    var scrapper = function (rebW) { return wpick(st, offL, function (x) { var h = trait(x, 'hustle') / 50; return Math.max(1, rebW ? x.attrs.reb - 30 : 10) * h * h; }); };
    if (kind === 'tov' && !saved) {
      var sv = scrapper(false);
      if (sv && chance(st, clamp(0.05 + hd * 0.004 + (trait(sv, 'hustle') - 50) * 0.0015, 0.01, 0.15))) {
        var nx = this._poss(side, true), svn = sv.isMe ? 'you' : this._name(sv, side);
        nx.text = (sv.isMe ? 'you dive on the floor to save it' : svn + pick(st, [' dives on the floor to save it', ' wins the scramble for a loose ball', ' saves it from going out of bounds'])) + ' — ' + nx.text;
        nx.hustle = true;
        return nx;
      }
    }
    var oreb = null;
    if (kind === 'miss2' || kind === 'miss3' || kind === 'block') {
      var cr = scrapper(true);
      if (cr && chance(st, clamp(0.045 + hd * 0.004 + (trait(cr, 'hustle') - 50) * 0.0015, 0.01, 0.16))) {
        oreb = { pl: cr, made: chance(st, clamp(0.5 + ((cr.attrs.inside || 60) - 65) * 0.004 + (trait(cr, 'hustle') - 50) * 0.002, 0.3, 0.75)) };
      }
    }
    var tpl = pick(st, (me ? YOU_PH : PH)[kind]);
    var pn = me ? 'you' : this._name(sh, side), dn = dp ? (dp.last || sur(dp.name)) : 'the defence';
    if (/^the /.test(pn) && tpl.indexOf('{ps}') >= 0) pn = sh.last || sur(sh.name);
    var text = fill(tpl, { p: pn, d: dn, ps: poss(pn), ds: poss(dn) });
    // describe the called play (stars' sets, pick and rolls, kick-outs...) instead of a generic phrase
    var partner = call && call.partner, pIsMe = !!(partner && partner.isMe), assisted = call && pts >= 2 && !/^ft/.test(kind) && chance(st, call.ast * (1 - 0.5 * tv));
    if (call && !me && /^(three|jumper|lay|dunk|post|miss3|miss2)$/.test(kind)) {
      var oc = { three: 'three', jumper: 'mid', lay: 'rim', dunk: 'dunk', post: 'post', miss3: 'miss', miss2: 'miss' }[kind];
      var pnm = /^the /.test(pn) ? (sh.last || sur(sh.name)) : pn, an = partner && !pIsMe ? (partner.last || sur(partner.name)) : null;
      var ptxt = C.phrase(call, oc, { p: pnm, ps: poss(pnm), a: an, as: an ? poss(an) : null, d: dn }, function () { return rnd(st); });
      if (ptxt && (oc !== 'miss' || call.id !== 'motion')) text = ptxt;
    }
    this._calls = this._calls || { us: {}, them: {} };
    if (call) { this._calls[side][call.id] = (this._calls[side][call.id] || 0) + 1; this._lastCall = call; }
    if (me) {
      var L = this.myLine; L.pts += pts;
      if (kind !== 'tov' && kind.indexOf('ft') < 0) { L.fga++; if (pts) L.fgm++; if (/3|three/.test(kind)) { L.tpa++; if (pts) L.tpm++; } }
      if (kind.indexOf('ft') === 0) { L.fta += 2; L.ftm += pts; }
    } else {
      this._credit(sh, pts);
      if (pts > 0 && (sh.superstar || sh.star) && this.box[sh.id].pts >= 12 && chance(st, sh.superstar ? 0.45 : 0.25)) {
        text += pick(st, [' — that\'s ' + this.box[sh.id].pts + ' tonight', ' (' + this.box[sh.id].pts + ' pts)', ' — ' + this.box[sh.id].pts + ' and counting']);
      }
      if (!this.sat) { // the AI plays sometimes involve YOU
        var P = this.state.player, ma = P.attrs, pos = P.position;
        if (side === 'us' && pts >= 2 && kind !== 'ft2' && (call ? pIsMe && assisted : !/putback|alley|lob|—|\(/.test(text) &&
            chance(st, 0.02 + Math.max(0, ma.pass - 40) / 900 + (pos === 'PG' ? 0.06 : pos === 'SG' ? 0.02 : 0)))) {
          this.myLine.ast++; text += pick(st, MY_AST);
        } else if (side === 'them' && (kind === 'miss2' || kind === 'miss3') && !oreb &&
            chance(st, rebPer36(P) * 0.0125)) {
          this.myLine.reb++; text += pick(st, MY_REB);
        } else if (side === 'them' && kind === 'tov' && chance(st, 0.1 + ma.steal / 600)) {
          this.myLine.stl++; text = fill(pick(st, ['you pick {ps} pocket', 'you jump the passing lane and steal it from {p}', 'you poke it away from {p}']), { p: pn, ps: poss(pn) });
        } else if (myBlk) {
          this.myLine.blk++; text = fill(pick(st, ['you swat {p} into the stands', 'you pin {ps} layup on the glass']), { p: pn, ps: poss(pn) });
        }
      }
    }
    // contract v8 flavour: tunnel vision, nerves of steel / nerves, and the hustle putback
    if (!me && tv > 0.25 && /^(three|jumper|miss3|miss2)$/.test(kind) && chance(st, tv * 0.5)) text += pts ? ' — waves off the screen and does it himself' : ' — forced up with two defenders on him';
    else if (!me && clutch && pts > 0 && clutchMind(sh) >= 72 && chance(st, 0.35)) text += pick(st, [' — ice in the veins', ' — not even a flinch', ' — cold-blooded']);
    else if (!me && clutch && pts === 0 && kind !== 'tov' && clutchMind(sh) <= 40 && chance(st, 0.35)) text += pick(st, [' — looked tight on that one', ' — the moment got to him']);
    var extra = 0;
    if (oreb) {
      var cp = oreb.pl, cn = cp.isMe ? 'you' : (cp === sh ? 'he' : this._name(cp, side));
      if (oreb.made) {
        extra = 2;
        if (cp.isMe) { this.myLine.pts += 2; this.myLine.fgm++; this.myLine.fga++; } else this._credit(cp, 2);
      }
      if (cp.isMe) this.myLine.reb++;
      text += oreb.made ? pick(st, ['; ' + cn + ' crashes the glass and puts it back', ', but ' + cn + ' keeps it alive and scores the putback', '; ' + cn + ' wins the scramble and lays it back in'])
        : pick(st, ['; ' + cn + ' grabs the offensive board, but the second try rims out', '; ' + cn + ' tips it out, nothing doing']);
    }
    return { side: side, pts: pts + extra, kind: kind, text: text, call: call ? call.id : null, shot: shotK, hustle: !!oreb, sh: sh };
  };

  GP._play = function (slot) {
    // steady pace, equal for both sides so margins stay realistic
    this._pace = (this._pace || 0) + this.paceStep;
    var st = this.state, list = [], nUs = Math.floor(this._pace), nThem = nUs;
    this._pace -= nUs;
    var first = chance(st, 0.5) ? 'us' : 'them', i;
    for (i = 0; i < Math.max(nUs, nThem) * 2; i++) {
      var side = (i % 2 === 0) ? first : (first === 'us' ? 'them' : 'us');
      if ((side === 'us' ? nUs : nThem) > Math.floor(i / 2)) list.push(this._poss(side));
    }
    var usPts = 0, themPts = 0, scoring = [];
    list.forEach(function (x) { if (x.side === 'us') usPts += x.pts; else themPts += x.pts; if (x.pts > 0) scoring.push(x); });
    var lead, text, us = this.my.name, them = this.opp.name;
    var nick = function (s) { return 'the ' + (s === 'us' ? us : them); };
    if (!list.length) { list.push(this._poss('us')); usPts = list[0].pts; if (usPts) scoring.push(list[0]); }
    if (!scoring.length) {
      var m = pick(st, list); lead = m.side;
      text = cap(m.text) + pick(st, ['.', '.', '. Empty trips both ways.', '. Nobody can buy a bucket.']);
    } else if (scoring.length === 1) {
      var s = scoring[0], other = list.filter(function (x) { return x.side !== s.side; })[0]; lead = s.side;
      text = other && chance(st, 0.45) ? cap(other.text) + '. ' + pick(st, ['At the other end, ', 'Then ', 'Moments later ']) + s.text : cap(s.text);
      text += s.pts === 3 || s.kind === 'dunk' ? pick(st, ['!', '.']) : '.';
    } else if (scoring.length === 2) {
      var a = scoring[0], b = scoring[1];
      if (a.side === b.side) {
        lead = a.side;
        text = cap(a.text) + ', then ' + b.text + ' — a quick ' + (lead === 'us' ? usPts + '-' + themPts : themPts + '-' + usPts) + ' burst for ' + nick(lead) + '.';
      } else {
        lead = usPts === themPts ? b.side : (usPts > themPts ? 'us' : 'them');
        text = cap(a.text) + '. ' + pick(st, ['', 'At the other end, ', 'Right back the other way: ', 'Answer: ']) + b.text + '.';
      }
    } else {
      lead = usPts === themPts ? scoring[scoring.length - 1].side : (usPts > themPts ? 'us' : 'them');
      var feat = scoring.filter(function (x) { return x.side === lead; }).pop();
      var hi = Math.max(usPts, themPts), lo = Math.min(usPts, themPts);
      if (hi >= 5 && hi - lo >= 4) text = cap(nick(lead)) + ' rip off a ' + hi + '-' + lo + ' run, capped when ' + feat.text + '!';
      else {
        var oth = scoring.filter(function (x) { return x.side !== lead; }).pop();
        text = oth ? pick(st, ['Back-and-forth: ', 'They trade buckets. ', '']) + cap(oth.text) + pick(st, [', but ', '. At the other end, ', '; ']) + feat.text + '.'
          : cap(nick(lead)) + ' keep scoring — ' + feat.text + '.';
      }
    }
    text = sentences(text).replace(/\.\./g, '.');
    if (slot.tip) text = 'Tip-off! ' + text;
    this.score.us += usPts; this.score.them += themPts;
    var pts = lead === 'us' ? usPts : themPts;
    return { type: 'play', text: text, side: lead, points: pts, feat: this._feature(list, lead, slot),
      anim: lead === 'us' ? (pts > 0 ? 'team_score' : 'team_miss') : (pts > 0 ? 'opp_score' : 'opp_miss') };
  };
  // contract v10: the trip the court shows for a play event (who brings it up, how it starts, who finishes, how)
  GP._feature = function (list, lead, slot) {
    try {
      var C = CoachMod(), st = this.state, own = list.filter(function (x) { return x.side === lead; });
      var f = own.filter(function (x) { return x.pts > 0; }).pop() || own[own.length - 1];
      if (!f || !f.sh) return null;
      var i = list.indexOf(f), prev = i > 0 ? list[i - 1] : null, other = lead === 'us' ? 'them' : 'us';
      var plan = this.gplan && this.gplan[lead], dplan = this.gplan && this.gplan[other], sty = plan && plan.style;
      // fast break after a turnover or a long rebound; the press picks up full court after a make
      var pp = prev && prev.kind === 'tov' ? 0.45 : prev && /^(miss|block)/.test(prev.kind) ? 0.12 : 0;
      if (sty === 'run' || sty === 'pace' || sty === 'press') pp += pp ? 0.12 : 0;
      var push = f.call === 'transition' || (!slot.tip && chance(st, pp));
      var press = !push && dplan && dplan.style === 'press' && (!prev || prev.pts > 0) && chance(st, 0.55);
      var floor = this.lu[lead].filter(function (x) { return x && !(x.isMe && this.sat); }, this);
      var b = C && C.bringUp ? C.bringUp(plan, floor, { R: function () { return rnd(st); }, shooter: f.sh, call: f.call, kind: f.kind,
        push: push, press: press, clutch: this._clutch() }) : null;
      return { side: lead, sh: f.sh.id, pos: f.sh.pos || null, kind: f.kind, pts: f.pts, bring: b, tip: !!slot.tip };
    } catch (e) { return null; }
  };

  GP._odds = function (o, t) {
    var p = o.base + (o.val - ODDS_REF) * o.k - (this.opp.rating - 72) * 0.004 + (o.mod || 0) + (o.adj || 0);
    if (OPT[o.id].off) p -= this.state.player.fame * 0.0008; // famous players draw extra defensive attention
    if (this.energy < 50) p -= (50 - this.energy) * 0.004 * this._fatigue();   // v8: compassion pushes through it
    // contract v8 intangibles
    var pr = this._pressure(this._mc || this._clutch());
    if (pr) p += (clutchMind(this.me) - 50) * 0.0012 * pr;
    p += this._badgeOdds(o);   // v119
    if (o.id === 'pass') p -= 0.08 * this._tv();
    if (o.id === 'boxout') p += (trait(this.me, 'hustle') - 50) * 0.002;
    if (o.id === 'steal') p += (trait(this.me, 'hustle') - 50) * 0.001;
    if (o.timing) { p += timingBonus(t); if (t != null && t >= 0.95) p = Math.max(p, 0.6); }
    return clamp(p, 0.04, 0.96);
  };
  // v119: your badges on the plays you make yourself, and the gene when it is the last shot
  GP._badgeOdds = function (o) {
    var w = badgeW(this.me), v = function (id) { return w[id] || 0; }, sit = this.pending && this.pending.sit && this.pending.sit.id, b = 0;
    if (o.id === 'shoot3') b = 0.02 * v('catch') + (sit === 'wing' ? 0.03 * v('closeout') : 0) + 0.01 * v('range');
    else if (o.id === 'mid') b = 0.03 * v('creator'); else if (o.id === 'rim') b = 0.015 * v('acrobat') + 0.015 * v('poster');
    else if (o.id === 'post') b = 0.03 * v('post'); else if (o.id === 'cross') b = 0.03 * v('ankles'); else if (o.id === 'pass') b = 0.03 * v('dimer');
    else if (o.id === 'steal') b = 0.02 * v('glove') + 0.01 * v('lanes'); else if (o.id === 'contest') b = 0.025 * v('artist') + 0.01 * v('rim'); else if (o.id === 'block') b = 0.02 * v('rim');
    if (w.gene && this._mc && OPT[o.id].off) b += GENE_SHOT;
    return b;
  };
  GP._ftOdds = function (o, t) {
    var ft = this.state.player.attrs.ft, p = 0.5 + (ft - 50) * 0.008, cl = !!(this.pending && this.pending.clutch);
    if (this.energy < 50) p -= (50 - this.energy) * 0.003 * this._fatigue();
    if (cl) p -= 0.03;
    if (cl && badgeW(this.me).gene) p += GENE_FT;   // v119
    var pr = this._pressure(cl);
    if (pr) p += (clutchMind(this.me) - 50) * 0.0012 * pr;   // v8: composure at the line
    if (o.timing) { p += timingBonus(t) * 0.8; if (t != null && t >= 0.95) p = Math.max(p, 0.85); }
    else p -= 0.03;
    return clamp(p, 0.25, 0.97);
  };

  GP._pickSit = function (list, kind, mult) {
    var st = this.state, P = st.player, pos = P.position, a = P.attrs;
    return wpick(st, list, function (s) {
      var w = (s.w && s.w[pos]) || 1;
      if (s.fav === 'hustle') w *= Math.pow(trait(P, 'hustle') / 50, 1.5);
      else if (s.fav) w *= 0.6 + (a[s.fav] || 50) / 100;
      if (s.id === 'post' && kind === 'offense') w *= 0.5 + Math.max(0, a.inside - 40) / 40;
      if (mult) w *= mult(s.id);
      return w;
    });
  };
  GP._teammate = function (want) { // a teammate on the floor (never you); want: 'three' | 'rim' | null
    var st = this.state, c = this.lu.us.filter(function (x) { return x && !x.isMe; });
    return wpick(st, c, function (x) {
      var v = want === 'three' ? x.attrs.three : want === 'rim' ? Math.max(x.attrs.dunk, x.attrs.layup, x.attrs.inside) : x.ovr;
      return Math.pow(Math.max(1, v - 35), 2);
    });
  };

  // Build the options of a moment. sit.opts keys: shoot3 mid rim post cross pass2 pass3 | contest steal block charge boxout
  GP._options = function (kind, sit, ctx) {
    var st = this.state, P = st.player, a = P.attrs, pos = P.position, self = this, opts = [], intern = {};
    var keys = Object.keys(sit.opts), ids = [];
    this._mc = !!ctx.clutch;
    keys.forEach(function (k) {
      if (k === 'rim') { ids.push({ id: 'layup', k: k }); if (canDunk(P) && chance(st, sit.dunk == null ? 0.4 : sit.dunk)) ids.unshift({ id: 'dunk', k: k }); }
      else if (k === 'pass2' || k === 'pass3') ids.push({ id: 'pass', k: k });
      else ids.push({ id: k, k: k });
    });
    if (kind === 'offense' && sit.id === 'post' && canDunk(P) && chance(st, 0.35) && ids.length < 5) ids.unshift({ id: 'dunk', k: 'post' });
    if (kind === 'offense' && sit.id === 'elbow' && a.inside >= 60 && ids.length < 5) ids.push({ id: 'post', k: 'post' });
    var D = ctx.def || {}, DA = D.attrs || {}, A = ctx.att || {}, AA = A.attrs || {};
    ids.slice(0, 5).forEach(function (it) {
      var id = it.id, def = OPT[id];
      var o = { id: id, base: def.base, k: def.k, timing: def.timing, pts: def.pts, attr: def.attr, mod: sit.opts[it.k] || 0, adj: 0 };
      if (id === 'contest') o.attr = sit.perim ? 'perD' : 'intD';
      if (id === 'charge') o.attr = a.perD >= a.intD ? 'perD' : 'intD';
      o.val = TRAIT_KEYS.indexOf(o.attr) >= 0 ? trait(P, o.attr) : a[o.attr];
      if (id === 'dunk') o.mod += 0.04;
      if (it.k === 'pass3') { o.base = 0.42; o.pts = 3; }
      if (kind === 'offense') {
        if (id === 'pass') {
          o.tm = it.k === 'pass3' ? self._teammate('three') : self._teammate('rim');
          var tv = it.k === 'pass3' ? o.tm.attrs.three : Math.max(o.tm.attrs.layup, o.tm.attrs.dunk, o.tm.attrs.inside);
          o.adj = (tv - 70) * 0.004 - ((DA.steal || 65) - 65) * 0.002;
        } else if (id === 'dive') o.adj = -(trait(D, 'hustle') - 50) * 0.004;
        else if (id === 'cross' || id === 'mid' || id === 'shoot3') o.adj = -((DA.perD || 65) - 65) * 0.003;
        else o.adj = -((DA.intD || 65) - 65) * 0.003;
        o.adj += ctx.mod || 0;
      } else {
        var av = id === 'steal' ? AA.dribble : id === 'boxout' ? AA.reb : id === 'block' ? Math.max(AA.layup || 0, AA.inside || 0, AA.dunk || 0) : (AA[sit.att] || 68);
        o.adj = -((av || 68) - 68) * 0.004;
        if (id === 'block') o.mod += pos === 'C' ? 0.05 : pos === 'PF' ? 0.03 : 0;
        if (id === 'boxout') o.mod += pos === 'C' ? 0.07 : pos === 'PF' ? 0.05 : pos === 'SF' ? 0.02 : 0;
        if (id === 'steal' && pos === 'PG') o.mod += 0.02;
      }
      var label = def.label;
      if (id === 'pass') label = (sit.id === 'loose' ? 'Tap it to ' : o.pts === 3 ? 'Kick out to ' : 'Dish to ') + (o.tm.last || sur(o.tm.name));
      var atRim = sit.id === 'break' || sit.id === 'lane' || sit.id === 'glass' || sit.id === 'post' || sit.id === 'shake';
      if (id === 'dunk' && !atRim) label = 'Drive & DUNK';
      if (id === 'layup' && ids.some(function (x) { return x.id === 'dunk'; })) label = 'Lay it in';
      if (id === 'layup' && sit.id === 'glass') label = 'Putback layup';
      if (id === 'mid' && (sit.id === 'post' || sit.id === 'elbow')) label = 'Turnaround jumper';
      if (id === 'shoot3' && sit.id === 'shake') label = 'Step-back three';
      if (id === 'cross') label = sit.id === 'iso' ? 'Crossover & attack' : 'Attack off the bounce';
      if (id === 'contest' && !sit.perim) label = 'Wall up';
      var pc = Math.round(self._odds(o, o.timing ? 0.8 : null) * 100) + '%';
      var sub = id === 'pass' ? 'assist ' + pc + (o.pts === 3 ? ' · 3PT' : '')
        : id === 'steal' ? 'risky · ' + pc : id === 'dunk' ? pc + ' · loud' : id === 'charge' ? pc + ' · no meter'
          : id === 'boxout' ? 'rebound ' + pc : id === 'block' ? pc + ' · bold' : id === 'cross' ? 'shake ' + pc + ' · risky' : id === 'dive' ? 'hustle ' + pc : pc;
      // meter (fixed per moment so repeated meter() calls are stable)
      var w = 0.10 + (o.val - ZONE_REF) * 0.0028;
      w *= 1 - 0.4 * (1 - Math.min(1, self.energy / 60)) * self._fatigue();
      w *= 1 - (self.opp.rating - 72) * 0.006;
      w *= 1 + (o.mod + o.adj) * 1.5;
      // v8: the clutch squeeze on the meter depends on your composure (calm = barely shrinks, nervous = much smaller)
      var cmz = clutchMind(self.me) - 50;
      if (ctx.clutch) w *= clamp(0.9 + cmz * 0.003, 0.78, 1.04);
      else if (self.playoff) w *= clamp(1 + cmz * 0.0012, 0.95, 1.05);
      if (def.off) w *= 1 - P.fame * 0.0015;
      w = clamp(w, 0.06, 0.34);
      o.meter = { zoneStart: +(0.3 + rnd(st) * (0.62 - w)).toFixed(3), zoneWidth: +w.toFixed(3),
        perfectWidth: +Math.max(0.035, w * 0.3).toFixed(3),
        speed: +(0.55 + (self.opp.rating - 60) * 0.01 + (id === 'shoot3' ? 0.1 : 0) + (ctx.clutch ? 0.15 : 0)).toFixed(2) };
      o.label = label;
      intern[id] = o;
      opts.push({ id: id, label: label, sub: sub, timing: !!def.timing, attr: o.attr });
    });
    return { opts: opts, intern: intern };
  };

  GP._setMoment = function (kind, sit, text, ctx, slot, extra) {
    var built = this._options(kind, sit, ctx);
    var ev = { type: 'moment', kind: kind, text: sentences(text), options: built.opts, clutch: !!ctx.clutch };
    if (extra) for (var k in extra) ev[k] = extra[k];
    this.pending = { ev: ev, slot: slot, opts: built.intern, sit: sit, kind: kind, clutch: !!ctx.clutch, ctx: ctx };
    ev.score = this._score(); ev.quarter = this.quarter; ev.clock = this.clock;
    return ev;
  };

  GP._ftMoment = function (shots, text, ctx, slot) {
    var st = this.state, ft = st.player.attrs.ft, self = this, intern = {}, opts = [];
    this._mc = !!ctx.clutch;
    ['ft', 'ft_safe'].forEach(function (id) {
      var def = OPT[id], o = { id: id, timing: def.timing, attr: 'ft', val: ft, label: def.label };
      var cmz = clutchMind(self.me) - 50;
      var w = clamp((0.10 + (ft - 30) * 0.003) * (1 - 0.3 * (1 - Math.min(1, self.energy / 60)) * self._fatigue()) *
        (ctx.clutch ? clamp(0.85 + cmz * 0.003, 0.74, 1.0) : self.playoff ? clamp(1 + cmz * 0.0012, 0.95, 1.05) : 1), 0.07, 0.34);
      o.meter = { zoneStart: +(0.3 + rnd(st) * (0.62 - w)).toFixed(3), zoneWidth: +w.toFixed(3), perfectWidth: +Math.max(0.035, w * 0.3).toFixed(3),
        speed: +(0.6 + (ctx.clutch ? 0.15 : 0)).toFixed(2) };
      intern[id] = o;
    });
    this.pending = { kind: 'ft', shots: shots, slot: slot, opts: intern, clutch: !!ctx.clutch, ctx: ctx, sit: { id: 'ft' } };
    ['ft', 'ft_safe'].forEach(function (id) {
      var o = intern[id], pc = Math.round(self._ftOdds(o, o.timing ? 0.8 : null) * 100) + '%';
      opts.push({ id: id, label: o.label, sub: id === 'ft' ? pc + ' per shot' : pc + ' · no meter', timing: o.timing, attr: 'ft' });
    });
    var ev = { type: 'moment', kind: 'offense', ft: true, shots: shots, text: text, options: opts, clutch: !!ctx.clutch,
      score: this._score(), quarter: this.quarter, clock: this.clock };
    this.pending.ev = ev;
    return ev;
  };

  GP._moment = function (slot) {
    var st = this.state, p = st.player, diff = this.score.us - this.score.them;
    var kind = slot.kind || 'offense', clutch = false, sit, text;
    var clk = fmtClock(slot.end + Math.round(slot.dur * 0.5));
    this.clock = clk;
    if (slot.clutch) {
      if (diff <= 0 && diff >= -3) { kind = 'offense'; clutch = true; }
      else if (diff >= 1 && diff <= 3) { kind = 'defense'; clutch = true; }
      else kind = diff > 0 ? 'offense' : (chance(st, 0.6) ? 'offense' : 'defense');
    }
    var myIdx = POSITIONS.indexOf(p.position), matchup = this.lu.them[myIdx] || this.lu.them[0];
    var C = CoachMod(), plU = this.gplan && this.gplan.us, plT = this.gplan && this.gplan.them, R_ = function () { return rnd(st); };
    // the opponent's go-to player (from their game plan), not just their highest rating
    var oppStar = this.opp.roster[0];
    if (plT && plT.goTo) this.opp.roster.forEach(function (x) { if (x.id === plT.goTo) oppStar = x; });
    var ctx = { clutch: clutch };
    if (kind === 'offense') {
      ctx.def = matchup;
      ctx.rimD = this.lu.them.filter(Boolean).sort(function (x, y) { return y.attrs.block - x.attrs.block; })[0];
      var tm = this._teammate(null);
      var map = { t: tm.last || sur(tm.name), d: this._name(matchup, 'them'), team: this.my.name, clock: clk };
      if (clutch) {
        sit = diff === -3 ? { id: 'clutch', opts: { shoot3: 0, mid: -0.02, cross: -0.02, pass3: -0.02 } } : { id: 'clutch', opts: { shoot3: -0.02, mid: 0, rim: 0, pass2: 0 }, dunk: 0.3 };
        text = diff === 0 ? 'Tied with ' + clk + ' left. Coach ' + (this.my.coach ? this.my.coach.last : '') + ' draws it up for YOU — win it!'
          : diff === -3 ? 'Down 3, ' + clk + ' on the clock. You need a three to tie — the ball is yours…'
            : 'Down ' + (-diff) + ', ' + clk + ' left. Everyone in the building knows where the ball is going…';
        text = text.replace('Coach  ', 'Coach ');
        // if the play is drawn up for your team's go-to star, the defence sends two at the star and it swings to you
        if (plU && plU.goTo && plU.goTo !== 'me') {
          var gs = null; this.my.roster.forEach(function (x) { if (x.id === plU.goTo) gs = x; });
          if (gs) text = (diff === 0 ? 'Tied with ' + clk + ' left.' : 'Down ' + (-diff) + ', ' + clk + ' left.') + ' The play is drawn up for ' + (gs.last || sur(gs.name)) +
            ', but they send two at ' + (gs.last || sur(gs.name)) + ' and the ball swings to YOU' + (diff === -3 ? ' behind the arc. Tie it!' : '. Your shot!');
        }
      } else {
        sit = this._pickSit(OFF_SITS, 'offense', C && plU ? function (id) { return C.mySitMult(plU, id); } : null);
        var t0 = (C && plU ? C.myCallText(plU, sit.id, R_) : '') + fill(pick(st, sit.texts), map);
        if (slot.clutch) {
          text = (diff >= 15 ? 'Garbage time, but the crowd wants a show. ' : diff > 0 ? 'Game\'s in hand — one more for the highlight reel? '
            : diff <= -15 ? 'Down big, but pride is on the line. ' : 'Down ' + (-diff) + ' late. Make it respectable. ') + t0;
        } else text = (p.fame >= 50 && chance(st, 0.25) ? pick(st, ['Double team coming! ', 'They\'re keying on you now. ']) : '') + t0;
        if (matchup && matchup.superstar && chance(st, 0.5)) text += ' ' + pick(st, ['A superstar guarding you — make it count.', 'Beat ' + (matchup.last) + ' here and it\'s on every highlight show.']);
      }
    } else {
      var useStar = clutch || chance(st, 0.55);
      var att = useStar ? oppStar : matchup;
      if (!att || att.isMe) att = oppStar;
      ctx.att = att;
      var helper = this._teammate(null), o2 = this.lu.them.filter(function (x) { return x && x !== att; });
      var other = wpick(st, o2.length ? o2 : [att], function (x) { return Math.max(1, x.attrs.reb - 30); });
      ctx.shooter = att; ctx.crasher = other;
      var an = this._name(att, 'them');
      if (clutch) {
        var three = diff === 3 || chance(st, 0.4);
        sit = { id: 'clutch', perim: att.pos !== 'C' && att.pos !== 'PF', att: three ? 'three' : 'mid', three: three, opts: { contest: 0, steal: -0.03, block: -0.02 } };
        text = 'Up ' + diff + ' with ' + clk + ' left. They\'re going to ' + an + (diff === 3 ? ' for a game-tying three' : '') + '. Get ONE stop!';
      } else {
        sit = this._pickSit(DEF_SITS, 'defense', C && plT && att === oppStar ? function (id) { return C.oppSitMult(plT, att.id, id); } : null);
        if (sit.id === 'board') ctx.att = other;
        text = fill(pick(st, sit.texts), { o: an, o2: this._name(other, 'them'), t: helper.last || sur(helper.name) });
        if (att.superstar && sit.id !== 'board' && !/rises|isolates/.test(text) && chance(st, 0.4)) text += ' ' + pick(st, [att.last + ' wants this one.', 'The crowd is already on its feet.', 'Every eye in the building is on ' + att.last + '.']);
      }
    }
    // contract v8: how YOU feel in the big moment (composure, compassion's tunnel vision)
    if (clutch || (this.playoff && slot.clutch)) {
      var cmv = clutchMind(this.me);
      text += cmv >= 72 ? ' Your heartbeat is slow. You want this.' : cmv <= 40 ? ' Your hands feel heavy…' : '';
      if (kind === 'offense' && tunnel(this.me) >= 0.4) text += ' You only see the rim.';
    } else if (kind === 'offense' && this.energy < 40 && tunnel(this.me) >= 0.4) text += ' Your legs are gone, but you only see the rim.';
    // contract v10: how the trip gets to this moment on court (who brings it up, the play call, where the ball ends up)
    var bring = null;
    try {
      if (C && C.bringUp) {
        var bs = sit.id === 'clutch' && kind === 'offense' && plU && plU.goTo && plU.goTo !== 'me' ? 'wing' : sit.id;
        bring = kind === 'offense'
          ? C.bringUp(plU, this.lu.us, { R: R_, shooter: this.me, sit: bs, clutch: clutch })
          : C.bringUp(plT, this.lu.them, { R: R_, shooter: ctx.att, sit: sit.id, clutch: clutch,
            press: plT && plT.style === 'press' && chance(st, 0.4) });
        if (bring) bring.side = kind === 'offense' ? 'us' : 'them';
      }
    } catch (e) { bring = null; }
    return this._setMoment(kind, sit, text, ctx, slot, bring ? { bring: bring } : null);
  };

  GP.meter = function (optionId) {
    var m = this.pending;
    var o = m && (m.opts[optionId] || m.opts[Object.keys(m.opts)[0]]);
    if (!o) return { zoneStart: 0.45, zoneWidth: 0.15, perfectWidth: 0.04, speed: 0.9 };
    return { zoneStart: o.meter.zoneStart, zoneWidth: o.meter.zoneWidth, perfectWidth: o.meter.perfectWidth, speed: o.meter.speed };
  };

  // timing: 0..1 from the UI meter. >=0.95 PERFECT (big bonus), 0.6–0.95 GOOD (small bonus), <0.6 early/late (penalty).
  GP.choose = function (optionId, timing) {
    var m = this.pending, st = this.state, L = this.myLine, P = st.player;
    if (!m) return { success: false, points: 0, text: 'Nothing to choose right now.', anim: 'stop', score: this._score(), myLine: copy(L), error: true };
    var o = m.opts[optionId] || m.opts[m.ev.options[0].id];
    var t = o.timing ? (typeof timing === 'number' && isFinite(timing) ? clamp(timing, 0, 1) : 0.6) : null;
    var perfect = t != null && t >= 0.95;
    if (m.kind === 'ft') return this._chooseFT(m, o, t, perfect);
    var p = this._odds(o, t), ok = chance(st, p), ctx = m.ctx || {};
    var D = ctx.def, A = ctx.att;
    var S_ = ctx.shooter || A, C_ = ctx.crasher || A;
    var map = { t: o.tm ? (o.tm.last || sur(o.tm.name)) : '', d: D ? (D.last || sur(D.name)) : 'your man', o: A ? (A.last || sur(A.name)) : 'he',
      s: S_ ? (S_.last || sur(S_.name)) : 'the shooter', c: C_ ? (C_.last || sur(C_.name)) : 'their big' };
    var pts = 0, opp = 0, anim, text, follow = null, P_ = function (a) { return fill(pick(st, a), map); };
    var tag = perfect ? 'PERFECT! ' : '';
    if (m.kind === 'offense') {
      if (o.id === 'cross') {
        anim = 'crossover';
        if (ok) {
          text = P_(['You cross {d} over — they stumble. DAYLIGHT!', 'Hesi, crossover, gone. {d} is grabbing air!', 'Between the legs, behind the back — {d} bites hard!']);
          follow = { sit: SHAKE_SIT, text: pick(st, ['You\'ve got a step. Finish it!', 'Open floor in front of you — what now?', '{d} is recovering… go!']).replace('{d}', map.d) };
        } else if (chance(st, clamp(0.55 - P.attrs.dribble / 250, 0.12, 0.45))) {
          anim = 'turnover'; text = P_(['{d} reads it and pokes the ball away. Turnover.', 'You lose the handle off your foot. Turnover.']);
        } else {
          text = P_(['{d} stays in front of you. Shot clock: 3…', 'You can\'t shake {d}. Clock winding down…']);
          follow = { sit: STUCK_SIT, text: 'Shot clock is dying. Get something up!' };
        }
      } else if (o.id === 'dive') {   // contract v8: a 50/50 ball
        if (ok) {
          anim = 'steal';
          text = P_(['You hit the floor first and come up with it!', 'Full-extension dive — your ball! {d} can only watch.', 'You out-scrap {d} for it and call timeout from the floor… no, wait, you push it ahead!']);
          follow = { sit: SCRAMBLE_SIT, text: pick(st, ['Scramble! The defence is scattered. Make them pay!', 'The floor is wide open after the dive. Finish the play!']) };
        } else {
          anim = 'turnover'; text = P_(['{d} gets there a split second earlier. Their ball.', 'You dive, it squirts through your hands, {d} comes up with it.']);
        }
      } else if (o.id === 'pass') {
        if (ok) { pts = o.pts; L.ast++; anim = 'assist'; this._credit(o.tm, pts);
          text = o.pts === 3 ? P_(['{t} catches and buries the three — assist!', 'Skip pass, {t} lets it fly… SPLASH. Dime!'])
            : P_(['Perfect pocket pass — {t} slams it home!', 'You thread the needle and {t} lays it in. Assist!']); }
        else if (chance(st, clamp(0.38 - P.attrs.pass / 300, 0.08, 0.3))) { anim = 'turnover'; text = P_(['{d} jumps the lane — picked off!', 'Your pass sails into the crowd. Turnover.']); }
        else { anim = 'miss'; text = P_(['Great look, but {t} rims it out.', '{t} gets a clean look… and misses.']); }
      } else {
        var three = o.id === 'shoot3', def = OPT[o.id];
        L.fga++; if (three) L.tpa++;
        if (ok) {
          pts = o.pts; L.fgm++; if (three) L.tpm++;
          if (three) { anim = 'make3'; text = perfect ? pick(st, ['Pure release — nothing but net!', 'Wet. Absolutely wet. Splash from deep!']) : P_(['Bang! You drain the three!', 'Count it — three right over {d}!', 'You rise and splash it!']); }
          else if (o.id === 'mid') { anim = 'make2'; text = perfect ? 'Silky. The jumper never touches the rim.' : P_(['You stop on a dime and knock it down.', 'Fadeaway over {d} — good!', 'Elbow jumper: money.']); }
          else if (o.id === 'dunk') { anim = 'dunk'; text = perfect ? P_(['You take off from the dotted line — POSTER on {d}!!', 'Tomahawk! The rim is still shaking!']) : P_(['You hammer it home over {d}!', 'Two hands, all power. DUNK!']); }
          else if (o.id === 'post') { anim = 'layup'; text = P_(['Drop step, baseline spin — you lay it in over {d}.', 'Jump hook over {d}. Soft as a pillow.', 'Up-and-under! {d} is still in the air.']); }
          else { anim = 'layup'; text = P_(['You glide past {d} and kiss it off the glass.', 'Hesitation, burst, reverse layup. Easy.', 'Euro-step around {d} — and in!']); }
          if (m.clutch && this.score.us + pts > this.score.them && this.score.us <= this.score.them) text += ' THE CROWD ERUPTS!';
          if (chance(st, def.foul * 0.45)) { text += ' AND-ONE! {d} fouled you on the way up.'.replace('{d}', map.d); follow = { ft: 1 }; }
        } else {
          var RB = ctx.rimD && (o.id === 'post' || chance(st, 0.6)) ? ctx.rimD : D;
          map.b = RB ? (RB.last || sur(RB.name)) : map.d;
          if (def.rim && chance(st, clamp(def.blk + (((RB && RB.attrs.block) || 60) - 60) * 0.004, 0.15, 0.65))) {
            anim = 'block_by_opp'; text = RB === D ? P_(['{d} meets you at the rim — rejected!', '{d} stays home and swats it!'])
              : P_(['{b} comes from nowhere and swats it!', '{b} rotates over — REJECTED!', 'You get past {d}, but {b} is waiting at the rim. Blocked!']);
          } else if (chance(st, def.foul)) {
            anim = 'miss'; text = P_(['Whistle! {d} hacks you on the shot.', 'You take the hit from {d} — foul!', 'Contact! {d} gets you on the arm.']);
            follow = { ft: three ? 3 : 2 };
          } else {
            anim = 'miss'; text = three ? pick(st, ['Rattles in and out.', 'Front rim. No good.', 'Just long — off the back iron.'])
              : o.id === 'dunk' ? 'You hammer it off the back iron!' : pick(st, ['Rolls around the rim… and out.', 'Short. No good.', 'Your shot spins out.']);
          }
        }
      }
    } else { // defense
      var sit = m.sit, threeS = !!sit.three, foul = false;
      if (ok) {
        if (o.id === 'steal') {
          L.stl++; anim = 'steal';
          if (chance(st, 0.55)) { pts = 2; L.fgm++; L.fga++; text = P_(['STEAL! You jump the lane and race the other way for the layup!', 'You rip {o} clean — coast to coast for two!']); }
          else text = P_(['Pickpocket! You poke it loose from {o}.', 'You read it all the way — steal!']);
        } else if (o.id === 'block' || (o.id === 'contest' && perfect && sit.id !== 'shot' && chance(st, 0.35))) {
          L.blk++; anim = 'block'; text = P_(['SWAT! You send {o}\'s shot into row three!', 'Pinned on the glass! {o} has no answer.']);
        } else if (o.id === 'boxout') { L.reb++; anim = 'rebound'; text = P_(['{s} misses — bodies fly, but you seal {c} out and rip down the board.', '{s} clanks it. You put a body on {c} and grab it with two hands.']); }
        else if (o.id === 'charge') { anim = 'stop'; text = P_(['You plant your feet — offensive foul on {o}!', 'Charge! {o} bowls you over and the whistle goes your way.']); }
        else {
          anim = 'stop'; text = sit.perim ? P_(['Hand in the face — {o} misses!', 'You stay down, stay with {o}, and force the miss.']) : P_(['You wall up — {o} has to throw up a prayer. Miss!', 'Chest to chest with {o}. No angle. Miss!']);
          if (chance(st, 0.4)) { L.reb++; text += ' And you grab the board.'; }
        }
      } else {
        anim = 'scored_on'; opp = threeS && o.id !== 'steal' && o.id !== 'boxout' ? 3 : 2;
        if (o.id === 'boxout') text = P_(['{s} misses, but {c} out-muscles you and tips it back in.', 'Off the rim — {c} skies over you for the putback.']);
        else if (o.id === 'steal') text = P_(['You gamble and miss — {o} waltzes in for an easy two.', '{o} spins away from your reach. Bucket.']);
        else if (o.id === 'block') { foul = chance(st, 0.3); text = P_(['You bite on the pump fake — {o} scores.', '{o} finishes through your contest.']); }
        else if (o.id === 'charge') { foul = chance(st, 0.45); text = P_(['Blocking foul on you — {o} scores anyway.', 'You were still sliding. {o} gets the bucket.']); }
        else text = opp === 3 ? P_(['{o} drains it over your outstretched hand.', 'Too late — {o} buries the three.']) : P_(['{o} scores over your contest.', 'Tough shot, but {o} makes it.']);
        if (foul) { opp++; text += ' And-one.'; }
        var scorer = o.id === 'boxout' ? C_ : (sit.id === 'board' ? S_ : A);
        if (sit.id === 'board' && o.id !== 'boxout') scorer = C_;
        this._credit(scorer, opp);
        if (scorer && scorer.superstar && this.box[scorer.id] && this.box[scorer.id].pts >= 15) text += ' That\'s ' + this.box[scorer.id].pts + ' for ' + (scorer.nickname || scorer.last) + '.';
      }
    }
    if (o.id !== 'pass') L.pts += pts;
    this.score.us += pts; this.score.them += opp;
    var good = m.kind === 'offense' ? (o.id === 'cross' || o.id === 'dive' ? ok : ok && pts > 0) : ok;
    // contract v8: delivering in the clutch builds composure (once a game)
    var compUp = false;
    if (m.clutch && good && !this._compUp && P.traits && P.traits.composure < TRAIT_MAX && chance(st, 0.35)) { P.traits.composure++; this._compUp = compUp = true; }
    this.momentum = clamp(this.momentum + (good ? (perfect ? 0.012 : 0.007) + (anim === 'dunk' ? 0.005 : 0) : -0.005), -0.03, 0.04);
    this.energy = Math.max(0, this.energy - 1.1);
    if (perfect && good) text = tag + text;
    this.pending = null; this.momentsPlayed++;
    if (compUp) text += ' (Composure +1)';
    var res = { success: good, points: pts, oppPoints: opp, text: text, anim: anim, perfect: perfect, odds: Math.round(p * 100),
      score: this._score(), myLine: copy(L), composureUp: compUp };
    this.log.push('[' + this.clock + '] YOU (' + o.id + (t != null ? ' t=' + t.toFixed(2) : '') + '): ' + text);
    if (follow) {
      res.followUp = true;
      if (follow.ft) {
        var ftxt = follow.ft === 1 ? 'One free throw to finish the and-one.' : follow.ft + ' free throws. ' + (m.clutch ? 'The whole arena is holding its breath…' : 'Step up and knock them down.');
        this._ftMoment(follow.ft, ftxt, { clutch: m.clutch }, m.slot);
      } else {
        this._setMoment('offense', follow.sit, follow.text, { clutch: m.clutch, def: D, rimD: ctx.rimD, mod: 0 }, m.slot, { followUp: true });
      }
    } else {
      this.clock = fmtClock(m.slot.end); this._clockSec = m.slot.end;
    }
    return res;
  };

  GP._chooseFT = function (m, o, t, perfect) {
    var st = this.state, L = this.myLine, p = this._ftOdds(o, t), made = 0;
    for (var i = 0; i < m.shots; i++) if (chance(st, p)) made++;
    L.fta += m.shots; L.ftm += made; L.pts += made; this.score.us += made;
    var text;
    if (m.shots === 1) text = made ? pick(st, ['Free throw is good — three-point play!', 'Calm as you like. And-one complete.']) : 'The free throw rims out. Still two points.';
    else if (made === m.shots) text = pick(st, ['Swish. Swish. ' + (m.shots === 3 ? 'Swish. All three.' : 'Both free throws.'), 'Ice in your veins: ' + made + '-for-' + m.shots + ' at the line.']);
    else if (made === 0) text = pick(st, ['Both clank off the rim. Ouch.', 'You leave them short. 0-for-' + m.shots + '.']);
    else text = made + '-for-' + m.shots + ' at the line.';
    if (m.clutch && made && this.score.us > this.score.them && this.score.us - made <= this.score.them) text += ' THE CROWD ERUPTS!';
    if (perfect && made) text = 'PERFECT! ' + text;
    this.energy = Math.max(0, this.energy - 0.3);
    this.momentum = clamp(this.momentum + (made === m.shots ? 0.004 : made ? 0 : -0.004), -0.03, 0.04);
    this.pending = null; this.momentsPlayed++;
    this.clock = fmtClock(m.slot.end); this._clockSec = m.slot.end;
    this.log.push('[' + this.clock + '] YOU (ft x' + m.shots + (t != null ? ' t=' + t.toFixed(2) : '') + '): ' + text);
    return { success: made > 0, points: made, oppPoints: 0, text: text, anim: made ? 'make2' : 'miss', ft: true, made: made, shots: m.shots,
      perfect: perfect, odds: Math.round(p * 100), score: this._score(), myLine: copy(L) };
  };

  GP._score = function () { return { us: this.score.us, them: this.score.them }; };

  GP.next = function () {
    if (this.done) return this.done;
    if (this.pending) return this.pending.ev; // must be resolved with choose() first
    var q = this.quarter - 1, slots = this.plan[q], ev;
    if (this.slot >= slots.length) {
      if (this.quarter < 4) {
        var us = this.score.us, th = this.score.them, lead = us === th ? 'All square.'
          : (us > th ? 'The ' + this.my.name : 'The ' + this.opp.name) + ' lead by ' + Math.abs(us - th) + '.';
        var hot = this._hot();
        ev = { type: 'quarter', quarter: this.quarter + 1, text: (this.quarter === 2 ? 'Halftime: ' : 'End of Q' + this.quarter + ': ') + us + '-' + th + '. ' + lead + (hot ? ' ' + hot : ''), score: this._score() };
        this.quarter++; this.slot = 0; this.clock = '12:00';
        this.log.push('--- ' + ev.text);
        return ev;
      }
      if (this.score.us === this.score.them) return this._overtime();
      return this._finish();
    }
    var slot = slots[this.slot++];
    if (slot.t === 'moment') {
      ev = this._moment(slot);
      this.log.push('[' + this.clock + '] MOMENT (' + ev.kind + '): ' + ev.text + '  {' + ev.options.map(function (o) { return o.id + ' ' + o.sub; }).join(' | ') + '}');
    } else {
      this._clockSec = slot.end + slot.dur;
      ev = this._play(slot); this.clock = fmtClock(slot.end); this._clockSec = slot.end;
      this.log.push('[' + this.clock + '] ' + ev.text + '  (' + this.score.us + '-' + this.score.them + ')');
      ev.score = this._score(); ev.quarter = this.quarter; ev.clock = this.clock;
    }
    return ev;
  };
  GP._top = function (side) {
    var best = null, self = this;
    Object.keys(this.box).forEach(function (id) {
      var b = self.box[id], mine = self.my.roster.indexOf(b.pl) >= 0;
      if ((side === 'us') === mine && (!best || b.pts > best.pts)) best = b;
    });
    return best;
  };
  GP._hot = function () {
    var t = this._top('them'), u = this._top('us'), L = this.myLine;
    var c = [];
    if (t && t.pts >= 10) c.push((t.pl.nickname && t.pl.superstar ? t.pl.nickname : t.pl.last) + ' has ' + t.pts + ' for the ' + this.opp.name + '.');
    if (!this.sat && L.pts >= 10) c.push('You have ' + L.pts + '.');
    else if (u && u.pts >= 10) c.push(u.pl.last + ' leads the ' + this.my.name + ' with ' + u.pts + '.');
    return c.join(' ');
  };

  GP._overtime = function () {
    var st = this.state, a = 0, b = 0, i, x;
    this._ot = (this._ot || 0) + 1;
    for (i = 0; i < 5; i++) { x = this._poss('us'); a += x.pts; x = this._poss('them'); b += x.pts; }
    if (a === b) { if (chance(st, 0.5 + (this._eff('us') - this._eff('them')))) a++; else b++; }
    this.score.us += a; this.score.them += b;
    var win = a > b, ev = { type: 'play', side: win ? 'us' : 'them', points: win ? a : b, anim: win ? 'team_score' : 'opp_score',
      text: 'OVERTIME! ' + (win ? 'The ' + this.my.name + ' outlast the ' + this.opp.name : 'The ' + this.opp.name + ' outlast the ' + this.my.name) +
        ' ' + Math.max(a, b) + '-' + Math.min(a, b) + ' in the extra five minutes.', score: this._score(), quarter: 4, clock: '0:00' };
    this.log.push('[0:00] ' + ev.text);
    return ev;
  };

  GP._finish = function () {
    var res = applyResult(this.state, this);
    this.done = { type: 'end', result: res };
    this.log.push('FINAL: ' + res.text);
    return this.done;
  };

  GP._autoPick = function () {
    var m = this.pending, best = null, bestEv = -1, self = this;
    if (m.kind === 'ft') return this.choose('ft', 0.55 + rnd(this.state) * 0.35);
    Object.keys(m.opts).forEach(function (id) {
      var o = m.opts[id], ev = self._odds(o, o.timing ? 0.75 : null) * (m.kind === 'offense' ? (id === 'cross' || id === 'dive' ? 1.9 : o.pts) : 1);
      if (ev > bestEv) { bestEv = ev; best = id; }
    });
    return this.choose(best, 0.55 + rnd(this.state) * 0.35);
  };

  // v132: a live career game is handed to this simulator where it stands (SIM TO END). M: the match. Your line is what you
  // did; a teammate's points so far are his, and the minutes a short quarter leaves out are shared by the rotation
  // (they used to be his points times four: 8 in a hot two minutes were 32).
  GP.pickUp = function (M) {
    var s = this, st = this.state, L = s.myLine || (s.myLine = {}), me = M.me, R = M.result(), P = st.player, i = 0;
    var N = liveAt(st, s.my, s.opp, { score: M.score, quarter: clamp(M.quarter, 1, 4), clock: M.clock, qlen: M.qlen }), rf = 1 - N.at / N.full;
    s.press = M.press ? Object.assign({}, M.press) : null; s.rep = M.rep || null;
    s.live = true; s.pending = null; s._ot = 0; s.box = {};
    if (me) ['pts', 'reb', 'oreb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'dstop', 'dbeat', 'dfga', 'dfgm'].forEach(function (x) { L[x] = me.line[x] || 0; });
    R.players.forEach(function (p) { if (!p.isMe && p.line.pts > 0) s._credit(p.pl, p.line.pts); });   // v89: the reserves who checked in too
    s.score = { us: N.a, them: N.b }; s.quarter = 1;
    [['us', N.a - M.score[0]], ['them', N.b - M.score[1]]].forEach(function (x) {
      for (var n = x[1]; n > 0;) { var k = Math.min(n, chance(st, 0.35) ? 3 : 2); s._credit(s._pickShooter(x[0]), k); n -= k; }
    });
    // the simulator leaves your boards and assists on a live game alone, so give the simmed part its share
    var at = P.attrs || {}, pos = P.position || 'SF', nz = function () { return (rnd(st) + rnd(st) + rnd(st) - 1.5) * 1.6; };
    L.reb = (L.reb || 0) + Math.max(0, Math.round(rf * rebPer36(P) + nz()));
    L.ast = (L.ast || 0) + Math.max(0, Math.round(rf * ((pos === 'PG' ? 7 : pos === 'SG' ? 3.5 : pos === 'SF' ? 2.8 : 2) + ((at.pass || 55) - 55) / 9) + nz()));
    // the same quarter, and the same point of it
    s.quarter = clamp(M.quarter, 1, 4); var c = clamp(M.clock * 720 / M.qlen, 0, 720), slots = s.plan[s.quarter - 1] || [];
    s._clockSec = c; s.clock = fmtClock(c);
    while (i < slots.length - 1 && slots[i].end >= c) i++;
    s.slot = i;
    // your grade is judged against the minutes the game really had: what you played plus the full-length rest
    s.gradeK = clamp(2880 / Math.max(60, N.seen + rf * 2880), 1, 6);
  };
  GP.simToEnd = function () {
    var guard = 0;
    while (!this.done && guard++ < 600) {
      if (this.pending) this._autoPick();
      else this.next();
    }
    return this.done;
  };

  // ------------------------------------------------------------------ contract v9: box scores, season + career stats
  // Every game (yours and AI vs AI) gets a full box score for both teams. Points come first (your game: what the
  // play-by-play credited; AI games: shared out by the coaching brain's shot shares), then the rest of the line is
  // built around them from each player's ratings, role and minutes. Lines are arrays in STAT_KEYS order.
  var STAT_MODEL = 2, HIST_GAMES = 82, STAT_KEYS = ['g', 'gs', 'min', 'pts', 'oreb', 'reb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'pm'];   // pm (v138): plus-minus
  var NSK = STAT_KEYS.length, SI = {}; STAT_KEYS.forEach(function (k, i) { SI[k] = i; });
  var HIST_TOP = 25, GAME_LOG_N = 5, YEAR0 = 2026;
  var REB_K = 2.2, REB_36 = 4.8;   // how steep the rating is, and what a 60 pulls down in 36 minutes
  // Rebounds (Shine): "high rebound = more rebounds". A man's pull on the glass is his Rebound rating, times his minutes. Nothing else.
  // v139, v140: what a star does with the shots he gives up (`freed`, see shareOut), per unit of it: a little of everything
  // (any), and most of it in his job on this team. A quarter less of the ball for a rim protector is half again the blocks
  var LOOK_FREED = 0.2, LOOK_HELP = 0.012, JOB_DOES = {
    any: { stl: 0.8, blk: 0.8, reb: 0.34, ast: 0.34, look: 0 }, rim: { blk: 2.8, reb: 1.2 }, lock: { stl: 2.8, blk: 0.8 },
    glass: { reb: 1.6, blk: 0.8 }, lead: { ast: 2.6 }, space: { look: 0.2, three: 0.4 } };
  function jobK(L, k) { var J = L.job && JOB_DOES[L.job.job]; return (JOB_DOES.any[k] || 0) + (J && J[k] || 0); }
  function energy(L, k) { return 1 + jobK(L, k) * (L.freed || 0); }
  function moreBlocks(L) { var r = blkRate(L.pl); return Math.max(r, Math.min(BLK_99, r * energy(L, 'blk'))); }   // up to what a 99 Block does, never past it
  function moreSteals(L) { var r = stealPull(L.pl); return Math.max(r, Math.min(STL_99, r * energy(L, 'stl'))); }   // the same for steals
  // and thieves together don't share one pile of steals: a team of them takes the ball away more (PRESS_PAR: the usual team)
  var STL_99 = Math.pow(99 / 60, 2.7), PRESS_PAR = 1.27, PRESS_TOV = 2.8, PRESS_STL = 0.4;
  function stealPull(x) { return Math.pow(Math.max(25, x.attrs.steal || 50) / 60, 1.9) * Math.pow(Math.max(25, x.attrs.perD || 50) / 60, 0.8); }
  function pressure(lines) {
    var s = 0, m = 0; lines.forEach(function (L) { if (L.min > 0) { s += L.min * moreSteals(L); m += L.min; } });
    return m ? clamp(s / m / PRESS_PAR - 1, -0.6, 1) : 0;
  }
  function rebPull(p) { return Math.pow(Math.max(25, (p.attrs && p.attrs.reb) || 50) / 60, REB_K); }
  function rebPer36(p) { return REB_36 * rebPull(p); }
  // Assists work the same way: a man's part of his team's assists is his Passing rating, times his minutes. The scheme
  // comes second: its floor general (or a star who runs the offense) has the ball more.
  // v109 (Shine: "kobe is one of the biggest ball hogs in nba history and he averaged like 4 assists a game"): whoever has the
  // ball finds people. AST_USE: how much a man's part of the offense, next to his teammates', adds to his Passing
  var AST_K = 2.6, AST_USE = 0.32;
  function astPull(p) { return Math.pow(Math.max(25, (p.attrs && p.attrs.pass) || 50) / 60, AST_K) * (1 + 0.2 * ToolsMod().mind(p)); }   // v116: and he sees the open man in time
  // Blocks (v106, Shine: "a 99 block should be around the 3's, 3.4's, with height having a slight role"). A man's blocks
  // are his own, not a cut of a fixed team total: of the two-pointers the other team takes while he is on the floor, a 99
  // Block gets a hand on BLK_99 of them, and it falls away steeply below that (BLK_K). His height moves it a little
  // (BLK_H an inch around BLK_H0, 6'10"), and so does how often he leaves his feet (the block tendency). Not his
  // position, his role or his other ratings: a team with a shot-blocker simply blocks more shots.
  var BLK_99 = 0.091, BLK_K = 3.6, BLK_H = 0.012, BLK_H0 = 82, BLK_TWOS = 45, BLK_PBP = 0.76;
  function blkHeight(p) { var h = +(p.look && p.look.heightIn) || BLK_H0; return clamp(1 + (h - BLK_H0) * BLK_H, 0.88, 1.08); }
  function blkRate(p) { return BLK_99 * Math.pow(Math.max(25, (p.attrs && p.attrs.block) || 50) / 99, BLK_K) * blkHeight(p) * tMul(p, 'block', 0.8, 1.1); }
  function blkPer36(p) { return blkRate(p) * BLK_TWOS * 0.75; }   // against a team that takes the usual number of twos
  function zline() { var a = []; for (var i = 0; i < NSK; i++) a.push(0); return a; }
  // unknown fields (old saves) stay null: they never mix with known numbers
  function addLine(acc, l) { for (var i = 0; i < NSK; i++) acc[i] = acc[i] == null || l[i] == null ? null : acc[i] + l[i]; return acc; }
  function binom(st, n, p) { var k = 0; for (var i = 0; i < n; i++) if (rnd(st) < p) k++; return k; }
  function yearOf(season) { return YEAR0 + season; }
  function apos(x) { return normPos(x.pos || x.position); }
  function hust(x) { return trait(x, 'hustle'); }

  function shotProfile(x, cs, L) {   // L (v139): his line, for what the stars next to him do for his looks
    var a = x.attrs || {}, rimA = Math.max(a.layup || 40, a.dunk || 40, a.inside || 40), mid = a.mid || 40, three = a.three || 40;
    var T = ToolsMod().off(x);   // v107: the athlete finishes, the smart one takes the right shot, the big body gets to the line
    var r3 = clamp(0.31 + (three - 65) * 0.009 - ((a.inside || 40) - 65) * 0.003 + (cs ? cs.three || 0 : 0) + 0.07 * tLean(x, 'shoot3') - 0.04 * tLean(x, 'drive'), 0.02, 0.66);
    var W = badgeW(x), p3 = clamp(0.365 * (1 + (three - 70) * 0.005) + T.iq * 0.012 + badgeShot(x, 'three', W), 0.22, 0.47);
    var rimP = clamp(0.5 + (rimA - mid) * 0.012 + 0.08 * tLean(x, 'drive') + 0.05 * tLean(x, 'post') - 0.06 * tLean(x, 'shootMid'), 0.15, 0.92);
    var pRim = clamp(0.55 * (1 + (rimA - 70) * 0.004) + T.ath * 0.03 + T.build * 0.012 + T.iq * 0.012 + badgeShot(x, tLean(x, 'post') > 0.4 ? 'post' : 'rim', W), 0.4, 0.73), pMid = clamp(0.48 * (1 + (mid - 70) * 0.004) + T.iq * 0.02 + badgeShot(x, 'mid', W), 0.34, 0.61);
    var p2 = rimP * pRim + (1 - rimP) * pMid;
    var ftr = clamp(0.2 + (Math.max(a.layup || 40, a.dunk || 40) - 65) * 0.003 + rimP * 0.08 - r3 * 0.15 + 0.04 * tLean(x, 'finish') + T.ath * 0.025 + T.build * 0.04, 0.08, 0.47);
    var pft = clamp(0.56 + ((a.ft || 50) - 50) * 0.007, 0.45, 0.95);
    var easy = 1; if (L) { easy = 1 + (LOOK_FREED + jobK(L, 'look')) * (L.freed || 0) + LOOK_HELP * (L.help || 0); p3 *= easy; p2 *= easy; pRim *= easy; pMid *= easy; r3 = Math.min(0.66, r3 + jobK(L, 'three') * (L.freed || 0)); }
    return { easy: easy, r3: r3, p3: p3, p2: p2, rim: rimP, pRim: pRim, pMid: pMid, ftr: ftr, pft: pft, ppa: (1 - r3) * 2 * p2 + r3 * 3 * p3 + ftr * pft };
  }
  // turn a point total into makes and attempts that add up exactly
  function splitPoints(st, P, minutes, sp, L) {
    var fgaE = Math.max(P / sp.ppa, minutes * 0.1);
    var fta = Math.max(0, Math.round(fgaE * sp.ftr * Math.exp(gauss(st) * 0.35) - 0.3)), ftm = Math.min(P, binom(st, fta, sp.pft));
    var R = P - ftm, s3 = sp.r3 * 3 * sp.p3 / ((1 - sp.r3) * 2 * sp.p2 + sp.r3 * 3 * sp.p3);
    var tpm = clamp(Math.round(R * s3 / 3 + gauss(st) * 0.7), 0, Math.floor(R / 3));
    if ((R - 3 * tpm) % 2) {
      var up = 3 * (tpm + 1) <= R;   // v164: which way the odd point goes depends on whether he is a shooter. (It gave men who can't shoot a three a game, and their 45% with it)
      if (up && chance(st, clamp(R * s3 / 3 - tpm + 0.5, 0, 1))) tpm++;
      else if (tpm > 0) tpm--;
      else { ftm++; R--; }
    }
    fta = Math.max(fta, ftm);
    var fg2m = (R - 3 * tpm) / 2, e3 = fgaE * sp.r3, e2 = fgaE - e3;
    var miss3 = Math.max(0, Math.round((0.5 * tpm * (1 - sp.p3) / sp.p3 + 0.5 * e3 * (1 - sp.p3)) * Math.exp(gauss(st) * 0.25)));
    var miss2 = Math.max(0, Math.round((0.5 * fg2m * (1 - sp.p2) / sp.p2 + 0.5 * e2 * (1 - sp.p2)) * Math.exp(gauss(st) * 0.22)));
    L.pts = P; L.ftm = ftm; L.fta = fta; L.tpm = tpm; L.tpa = tpm + miss3; L.fgm = fg2m + tpm; L.fga = fg2m + miss2 + tpm + miss3;
  }
  // multinomial: hand out n events by weight
  function scatter(st, list, n, wf, key) {
    if (n <= 0) return;
    var ws = list.map(wf), tot = 0, i, j;
    for (i = 0; i < ws.length; i++) tot += ws[i];
    if (tot <= 0) return;
    for (j = 0; j < n; j++) {
      var r = rnd(st) * tot;
      for (i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) break; }
      list[Math.min(i, ws.length - 1)][key]++;
    }
  }
  // round floats to integers that sum to `total` (largest remainder)
  function roundTo(vals, total) {
    var fl = vals.map(Math.floor), s = 0, i;
    for (i = 0; i < fl.length; i++) s += fl[i];
    var order = vals.map(function (v, k) { return k; }).sort(function (a, b) { return (vals[b] - fl[b]) - (vals[a] - fl[a]); });
    for (i = 0; s < total && i < order.length * 3; i++) { var k = order[i % order.length]; if (vals[k] > 0) { fl[k]++; s++; } }
    return fl;
  }

  // phase 1: minutes, points, shooting. side = { t, list (players), starters, pts, known {id: pts}, myLine, meMin, plan, given }
  function boxPhase1(st, side, totalMin, margin) {
    var plan = side.plan, list = side.list, starters = side.starters, sIds = {}, known = side.known || {};
    starters.forEach(function (x) { if (x) sIds[x.id] = 1; });
    // the minutes: one starter and one backup at every position, the whole game between them (see rotation)
    // (a game played live brings its own: the time each man really spent on the floor)
    var mins = side.given || rotation(st, list, starters, Math.round(totalMin / 5), side.meMin, margin, known, side.big).mins;
    // points: known (your game) or shared out by shot share
    var cs = coachStyle(side.t), lines = list.map(function (x) {
      return { pl: x, id: x.id, gs: sIds[x.id] ? 1 : 0, min: mins[x.id] || 0, pts: 0, oreb: 0, reb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 };
    });
    var my = null, pool = side.pts;
    lines.forEach(function (L) {
      if (L.pl.isMe) { my = L; pool -= side.myLine.pts || 0; }
      else if (known[L.id]) { L.pts = known[L.id]; pool -= L.pts; }
    });
    // minutes first, then role and scoring, then who else is out there (shareOut)
    var fed = shareOut(lines.filter(function (L) { return L.min > 0; }).map(function (L) { return { L: L, pl: L.pl, min: L.min, w: L.min * shotRate(L.pl, plan) }; }), plan ? plan.cap : SHARE_CAP, plan);
    fed.forEach(function (o) { o.L.freed = o.freed; o.L.help = o.help; o.L.job = o.job; o.L.rate = o.w / o.min; });
    var sh = fed.filter(function (o) { return !o.pl.isMe; });
    if (pool > 0 && sh.length) {
      var W = 0; sh.forEach(function (o) { o.w *= Math.exp(gauss(st) * 0.28); W += o.w; });
      var add = roundTo(sh.map(function (o) { return W > 0 ? pool * o.w / W : 0; }), pool);
      sh.forEach(function (o, i) { o.L.pts += add[i]; });
    } else if (pool < 0) {   // the play-by-play credited more than the scoreboard shows: trim the top scorer
      var top = lines.filter(function (L) { return !L.pl.isMe; }).sort(function (a, b) { return b.pts - a.pts; })[0];
      if (top) top.pts = Math.max(0, top.pts + pool);
    }
    lines.forEach(function (L) {
      if (L.pl.isMe) return;
      if (L.min <= 0) { L.pts = 0; return; }
      splitPoints(st, L.pts, L.min, shotProfile(L.pl, cs, L), L);
    });
    if (my) {   // your line is what you did on the floor
      var M = side.myLine;
      ['pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta'].forEach(function (k) { my[k] = M[k] || 0; });
    }
    var sum = { fga: 0, fgm: 0, tpa: 0, ftx: 0, tov: 0, oreb: 0 };
    lines.forEach(function (L) { sum.fga += L.fga; sum.fgm += L.fgm; sum.tpa += L.tpa; sum.ftx += L.fta - L.ftm; });
    return { side: side, lines: lines, my: my, sum: sum };
  }
  // phase 2: rebounds, assists, steals, blocks, turnovers (needs the other team's shooting)
  function boxPhase2(st, B, O) {
    var side = B.side, plan = side.plan, lines = B.lines.filter(function (L) { return L.min > 0; }), M = side.myLine, my = B.my, nz = Math.sqrt(side.part == null ? 1 : side.part);
    var others = lines.filter(function (L) { return !L.pl.isMe; });
    var mm = function (L) { return L.min / 36; };
    var oppMiss = O.sum.fga - O.sum.fgm;
    var drebN = Math.max(0, Math.round((oppMiss - O.orebN) * (B.dk || 0.95) + (O.sum.ftx == null ? 4 : O.sum.ftx) * 0.45 + gauss(st) * 1.5 * nz));   // ftx: missed free throws, about half of them live
    var orebN = B.orebN, tovN = B.tovN;
    var stlN = Math.max(0, Math.round(O.tovN * 0.56 * (1 + PRESS_STL * B.press) + gauss(st) * 1.2 * nz));
    var astN = Math.max(0, Math.round(B.sum.fgm * 0.63 + gauss(st) * 2.5 * nz));
    if (my) {   // yours came from the game itself
      var mr = M.reb || 0, mo = Math.min(mr, Math.round(mr * 0.22 + (rnd(st) < 0.3 ? 1 : 0) * (mr > 0 ? 1 : 0)));
      my.oreb = mo; my.dreb = mr - mo; my.ast = M.ast || 0; my.stl = M.stl || 0; my.blk = M.blk || 0;
      my.tov = Math.max(0, Math.round((my.fga + my.fta * 0.44) * 0.1 + gauss(st) * 0.8));
      orebN -= mo; drebN -= my.dreb; astN -= my.ast; stlN -= my.stl; tovN -= my.tov;
    }
    var pw = function (v, k) { return Math.pow(Math.max(25, v || 50) / 60, k); };
    var glass = function (L) { return L.min * rebPull(L.pl) * energy(L, 'reb'); };
    scatter(st, others, orebN, glass, 'oreb');
    scatter(st, others, drebN, glass, 'dreb');
    var ballN = 0, ballM = 0; others.forEach(function (L) { ballN += L.rate * L.min; ballM += L.min; });
    var ball = ballN / Math.max(1, ballM) || 1;
    scatter(st, others, astN, function (L) {
      var x = L.pl, r = plan && plan.roles ? plan.roles[x.id] : null, ty = plan && plan.info && plan.info[x.id] ? plan.info[x.id].ty.type : '';
      var rm = r === 'creator' ? 1.4 : (r === 'star' || r === 'costar') && /playmaker|playshooter|hub/.test(ty) ? 1.35 : r === 'star' ? 1.1 : 1;
      return L.min * astPull(x) * energy(L, 'ast') * rm * Math.pow(clamp(L.rate / ball, 0.5, 2.5), AST_USE) * tMul(x, 'share', 0.7, 1.35);
    }, 'ast');
    var role = function (x) { return plan && plan.roles ? plan.roles[x.id] : null; };
    // v9.2: ball hawks are the steal (steal + perimeter D) and block (block + interior D) leaders; stoppers and anchors more so
    scatter(st, others, stlN, function (L) { var x = L.pl; return mm(L) * moreSteals(L) * (role(x) === 'stopper' ? 1.3 : 1) * (hust(x) / 50) * tMul(x, 'steal', 0.6, 1.45) * tMul(x, 'lanes', 0.8, 1.2) * (1 + 0.12 * (badgeW(x).glove || 0) + 0.12 * (badgeW(x).lanes || 0)); }, 'stl');
    // blocks: every man against the twos taken while he was out there (see blkRate); never more than the twos they missed
    var twos = O.sum.fga - O.sum.tpa, floorMin = 0, miss2 = twos, blkN = my ? my.blk : 0;
    lines.forEach(function (L) { floorMin += L.min / 5; });
    if (O.lines) O.lines.forEach(function (L) { miss2 -= L.fgm - L.tpm; }); else miss2 = Math.round(twos * 0.45);   // (a generated past season has no opponent lines)
    others.forEach(function (L) { L.blk = floorMin > 0 ? binom(st, Math.round(twos * Math.min(1, L.min / floorMin) * (B.bk || 1)), moreBlocks(L)) : 0; blkN += L.blk; });
    for (var top = null; blkN > Math.max(0, miss2); blkN--) {
      top = others.reduce(function (a, L) { return !a || L.blk > a.blk ? L : a; }, null);
      if (!top || top.blk <= 0) break;
      top.blk--;
    }
    scatter(st, others, tovN, function (L) { var x = L.pl; return mm(L) * (0.4 + L.fga / 12) * pw(120 - (x.attrs.dribble || 60), 0.8) * tMul(x, 'contested', 0.9, 1.12) * tMul(x, 'chain', 0.92, 1.1) * (1 - 0.35 * ToolsMod().off(x).iq) * (1 - 0.15 * (badgeW(x).handle || 0)); }, 'tov');
    B.lines.forEach(function (L) { L.reb = L.oreb + L.dreb; });
  }
  function avgSmart(lines) { var s = 0, m = 0; lines.forEach(function (L) { s += ToolsMod().off(L.pl).iq * L.min; m += L.min; }); return m ? s / m : 0; }
  function boxSummary(st, B, O) {   // offensive rebounds and turnovers decided before phase 2
    B.press = pressure(B.lines);
    var side = B.side, plan = side.plan, miss = B.sum.fga - B.sum.fgm, hd = (avgTrait(side.list.slice(0, 8), 'hustle') - 50);
    var part = side.part == null ? 1 : side.part, nz = Math.sqrt(part);   // v132: the rest of a watched game is only a part of one
    B.orebN = Math.max(0, Math.round(miss * (0.235 + ((plan && plan.crash) || 0) * 0.03 + hd * 0.003) + gauss(st) * 1.5 * nz));
    B.tovN = Math.max(Math.round(4 * part), Math.round((12.5 - avgSmart(B.lines) * 3 + (O ? PRESS_TOV * pressure(O.lines) : 0)) * part + gauss(st) * 2.6 * nz));   // v107: a smart team keeps the ball
  }
  // one game, both teams. a/b: { t, pts, known, myLine (you, or null), plan }; returns lines per side
  // a game played live: seconds on the floor { id: seconds } become whole minutes that add up to the game's length
  function floorMinutes(list, sec) {
    var on = list.filter(function (x) { return sec[x.id] > 0; }), mins = {}, tot = 0, sum = 0;
    if (!on.length) return null;
    on.forEach(function (x) { tot += sec[x.id] / 60; mins[x.id] = Math.max(1, Math.round(sec[x.id] / 60)); sum += mins[x.id]; });
    on.sort(function (a, b) { return sec[b.id] - sec[a.id]; });
    for (var i = 0, d = Math.round(tot) - sum; d !== 0 && i < 400; i++) { var x = on[i % on.length], st = d > 0 ? 1 : -1; if (mins[x.id] + st >= 1) { mins[x.id] += st; d -= st; } }
    return mins;
  }
  // floor: a game played live, { us: {id: seconds on the floor}, them: {...} }: those are the minutes, as they happened
  // v138: plus-minus. known: { id: +/- } of a game that was played live, else worked out from the box score (own dice)
  function boxPM(st, lines, margin, t, known) {
    if (known) { lines.forEach(function (L) { L.pm = known[L.id] || 0; }); return; }
    ImpactMod().plusMinus(lines, margin, calDice(strHash('pm:' + t.id + ':' + st.season + ':' + (t.w + t.l) + ':' + margin) ^ (st.rng >>> 0)), function (x) { return skill(x) || 60; });
  }
  function gameBox(st, a, b, ot, floor, fpm) {
    var total = 240 + 25 * (ot || 0), margin = Math.abs(a.pts - b.pts);
    [a, b].forEach(function (s, k) {
      if (!s.plan) s.plan = teamPlan(st, s.t);
      var me = s.myLine ? meBoxEntry(st) : null;
      var on = floor && floor[k ? 'them' : 'us'] ? s.t.roster : playing(st, s.t).roster;
      s.list = on.slice(); if (me) s.list.push(me);
      s.starters = startersOf(on, me ? me.pos : null);
      s.given = floor && floor[k ? 'them' : 'us'] ? floorMinutes(s.list, floor[k ? 'them' : 'us']) : null;
      if (me) { s.starters[POSITIONS.indexOf(me.pos)] = me; s.meMin = s.meMin != null ? clamp(s.meMin + (ot || 0) * 3, 16, 44) : myMinutes(st, ot); }
    });
    var A = boxPhase1(st, a, total, margin), B = boxPhase1(st, b, total, margin);
    boxSummary(st, A, B); boxSummary(st, B, A);
    boxPhase2(st, A, B);
    boxPhase2(st, B, A);
    boxPM(st, A.lines, a.pts - b.pts, a.t, fpm && fpm.us); boxPM(st, B.lines, b.pts - a.pts, b.t, fpm && fpm.them);
    return { a: A.lines, b: B.lines };
  }
  // ---- v164: A GAME, PLAYED. Every game between two league teams nobody watches, possession by possession: who has the ball, what
  // he shoots, whether it goes in, who gets the board. The score is what they made. So a man who can't miss tonight wins the game for his
  // team, a cold star loses one, and over a season it adds up to what the ratings say.
  // What is fixed beforehand is only what is likely: `gameEdge` (how much better a team is) sets how well a team shoots on a usual night.
  // Everything else comes from the players:
  //   HIS NIGHT     how aggressive he is and how the ball feels (NIGHT_*), next to his confidence and the year he is having (handOf)
  //   HOT HAND      makes bring him the ball more often, misses less (HEAT_*). Nobody is held back for scoring a lot
  //   MATCHUPS      the man who guards him, and a team that protects the paint better than the arc (or the other way round)
  //   COMPOSURE     every shot in the playoffs and in the last minutes of a close game, for him and against him
  //   HUSTLE        second chances, and how hard a team that is behind keeps coming
  //   THE COACH     sits the starters in a blowout, leaves them on in a close finish
  var POSS = 99, TEAM_PTS = 108, LEAN_K = 0.5, SEG = 8, CLOSE = 8, NIGHT_USE = 0.13, NIGHT_HAND = 0.02, HEAT_UP = 0.06, HEAT_DN = 0.055, HEAT_LO = -0.35, HEAT_HI = 0.5, TURN = 0.055;
  var COAST = 0.0032, KEEP = 0.83, WALL_K = 0.0011, MAN_K = 0.0005, MIND_K = 0.0014, PO_MIND = 0.4;
  // the year he is having: some summers it all comes together, some it doesn't. The same for him all season, no dice (the league's own fate decides), and it
  // is not a rating: it shows in what he does, and so in his Intangibles. The young and the old swing more than men in their prime.
  var YEAR_K = 0.017;
  function yearForm(st, p) {
    var L = st.league; if (L.fate == null) L.fate = strHash('fate:' + st.rng);
    return fixedBell(L.fate + ':' + p.id + ':' + st.season + ':year') * YEAR_K * (p.age <= 23 || p.age >= 33 ? 1.25 : 1);
  }
  // his confidence: a good night is carried into the next one, and so is a bad one (less so by a composed man). It fades in a couple of weeks. p.fm: [season, value]
  var CONF_KEEP = 0.9, CONF_K = 0.0048;
  function confOfMan(st, p) { return p.fm && p.fm[0] === st.season ? p.fm[1] : 0; }
  function handOf(st, p) { return yearForm(st, p) + confOfMan(st, p); }
  function believe(st, L) {
    var p = L.pl; if (L.min < 8) return;
    var z = clamp((L.pts - L.exp) / (1.15 * Math.sqrt(L.fga + 0.44 * L.fta + 1)), -2.5, 2.5), c = clamp((trait(p, 'composure') - 50) / 50, -1, 1);
    p.fm = [st.season, Math.round((confOfMan(st, p) * CONF_KEEP + z * CONF_K * (z < 0 ? 1 - 0.4 * c : 1 + 0.15 * c)) * 1e5) / 1e5];
  }
  function takeFloor(st, t, big) {
    var plan = teamPlan(st, t), cs = coachStyle(t), list = t.roster.slice(), starters = startersOf(list, null), R = rotation(st, list, starters, 48, 0, 0, null, big), sIds = {}, X;
    starters.forEach(function (x) { if (x) sIds[x.id] = 1; });
    var lines = list.map(function (x) { return { pl: x, id: x.id, gs: sIds[x.id] ? 1 : 0, min: R.mins[x.id] || 0, pts: 0, oreb: 0, reb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0,
      plan: R.mins[x.id] || 0, t: 0, exp: 0, heat: 0, turn: 0, rate: shotRate(x, plan) }; });
    shareOut(lines.filter(function (L) { return L.min > 0; }).map(function (L) { return { L: L, pl: L.pl, min: L.min, w: L.min * L.rate }; }), plan ? plan.cap : SHARE_CAP, plan)
      .forEach(function (o) { o.L.freed = o.freed; o.L.help = o.help; o.L.job = o.job; o.L.rate = o.w / o.min; });
    var by = {}; lines.forEach(function (L) {
      var W = badgeW(L.pl); by[L.id] = L; L.sp = shotProfile(L.pl, cs, L); L.use = Math.exp(gauss(st) * NIGHT_USE); L.mind = clutchMind(L.pl) - 50; L.gene = W.gene ? 1 : 0; L.hot = 1 + 0.5 * (W.heat || 0);
      L.hand = handOf(st, L.pl) + gauss(st) * NIGHT_HAND + (big ? L.mind * MIND_K * PO_MIND : 0); L.legs = (trait(L.pl, 'compassion') - 50) * 0.0005;
    });
    X = { side: { t: t, plan: plan, list: list, starters: starters }, lines: lines, by: by, my: null, chart: R.chart, plan: plan, score: 0, orebN: 0, tovN: 0, carry: 0, big: big, dk: 0.88, bk: 0.86,
      wall: teamWall(list), hustle: avgTrait(list.slice(0, 8), 'hustle'), calm: mean(list.slice(0, 8).map(clutchMind)) };
    X.press = pressure(lines); X.po = clamp(0.235 + ((plan && plan.crash) || 0) * 0.03 + (X.hustle - 50) * 0.003, 0.1, 0.4);
    return X;
  }
  // who is on whom, and what the shape of the other team's defence does to his shots. Only the shape: how good it is as a whole is in the ratings
  function faceUp(X, O, P) {
    var on = [], ins = mean(O.side.list.slice(0, 8).map(inside)), out = mean(O.side.list.slice(0, 8).map(outside)), wx = clamp(O.wall - P.wall, -20, 20) * WALL_K, i;
    for (i = 0; i < 5; i++) { var a = X.chart.start[i], b = X.chart.back[i]; if (a) on.push([a, O.chart.start[i]]); if (b) on.push([b, O.chart.back[i]]); }
    // a coach with a stopper puts him on the man everything goes through, if they are anywhere near the same size
    var go = X.plan && X.plan.goTo, k = -1, g = -1; on.forEach(function (q, n) { if (q[0].id === go) g = n; if (q[1] && O.plan && O.plan.roles[q[1].id] === 'stopper' && (k < 0 || outside(q[1]) > outside(on[k][1]))) k = n; });
    if (g >= 0 && k >= 0 && k !== g && Math.abs(POSITIONS.indexOf(apos(on[g][0])) - POSITIONS.indexOf(apos(on[k][0]))) <= 2) { var h = on[g][1]; on[g][1] = on[k][1]; on[k][1] = h; }
    X.lines.forEach(function (L) { L.dr = -wx * 0.72; L.dj = wx * 0.28; });
    on.forEach(function (q) { var L = X.by[q[0].id], d = q[1]; if (!L || !d) return; L.dr -= (inside(d) - ins) * MAN_K; L.dj -= (outside(d) - out) * MAN_K; });
  }
  // how well they shoot tonight so that, on a usual night, they score `pts` in `n` trips. The better looks stars get next to each other come on top (EXTRA)
  var EXTRA = 0.75;
  function setTouch(X, pts, n) {
    var w = 0, A = 0, B = 0, C = 0, D = 0, tov = X.pt, po = X.po;
    X.lines.forEach(function (L) {
      if (!(L.plan > 0)) return; var s = L.plan * L.rate, p = L.sp, q = p.ftr / (2 + p.ftr), g = s * (1 - q), e = 1 / (1 + (p.easy - 1) * EXTRA); w += s; A += s * q * 2 * p.pft; C += g;
      B += g * e * (p.r3 * 3 * p.p3 + (1 - p.r3) * 2 * p.p2 + (p.r3 * p.p3 + (1 - p.r3) * p.p2) * 0.03); D += g * e * (p.r3 * p.p3 + (1 - p.r3) * p.p2);
    });
    A /= w; B /= w; C /= w; D /= w; var T = pts / n;
    X.touch = clamp((T * (1 - C * po) - (1 - tov) * A) / Math.max(0.01, (1 - tov) * B - T * D * po), 0.6, 1.5);
  }
  function setFloor(X, mins, mode) {   // who plays the next stretch and how much of it: mode 0 as planned, 1 the closers, -1 the end of the bench
    X.lines.forEach(function (L) { L.now = 0; });
    for (var i = 0; i < 5; i++) {
      var s = X.chart.start[i] && X.by[X.chart.start[i].id], b = X.chart.back[i] && X.by[X.chart.back[i].id], c = X.chart.third[i] && X.by[X.chart.third[i].id], k = s && b ? s.plan / 48 : s ? 1 : 0;
      if (mode > 0 && s) k = 1; if (mode < 0 && b) k = 0;
      if (s) s.now += mins * k; if (b) { var x = mode < 0 && c ? 0.5 : 1; b.now += mins * (1 - k) * x; if (x < 1) c.now += mins * (1 - k) * (1 - x); }
    }
    var S = X.floor = X.lines.filter(function (L) { return L.now > 0; }), w = 0; S.forEach(function (L) { L.t += L.now; w += L.now * L.rate; }); S.forEach(function (L) { L.due = L.now * L.rate / w; }); weigh(X, false);
  }
  function weigh(X, clutch) {
    var pl = X.plan; X.clutch = clutch; X.w = 0;
    X.floor.forEach(function (L) {
      var w = L.now * L.rate * L.use * Math.exp(L.heat + L.turn);
      if (clutch) w *= (pl ? L.id === pl.goTo ? 1.6 : L.id === pl.coStar ? 1.3 : 1 : 1) * clamp(1 + L.mind / 120, 0.75, 1.4) * (L.gene ? 1.5 : 1);
      L.w = w; X.w += w;
    });
  }
  // one trip down the floor
  function trip(st, X, lead, clutch, late) {
    if (rnd(st) < X.pt) { X.tovN++; return 0; }
    var f = X.touch * (1 + clamp(lead > 0 ? -lead * X.coast : -lead * X.chase, -0.12, 0.12)), got = 0, k = 0;
    if (clutch !== X.clutch) weigh(X, clutch);
    while (k++ < 5) {
      var r = rnd(st) * X.w, L = X.floor[0], i = 0; for (; i < X.floor.length; i++) { L = X.floor[i]; r -= L.w; if (r <= 0) break; }
      // (three: after a few of them they run him off the line)
      var sp = L.sp, h = L.hand + (clutch ? L.mind * MIND_K + (L.gene ? GENE_SHOT : 0) : 0) + (late ? L.legs : 0), made = 0;
      if (rnd(st) < sp.ftr / (2 + sp.ftr)) {   // to the line
        var pf = clamp(sp.pft + (clutch ? L.mind * 0.001 + (L.gene ? GENE_FT : 0) : 0), 0.4, 0.96); L.fta += 2; L.exp += 2 * sp.pft;
        for (i = 0; i < 2; i++) if (rnd(st) < pf) { L.ftm++; L.pts++; got++; }
        break;
      }
      var three = rnd(st) < sp.r3 * (L.tpm > 3 ? 1 - 0.04 * (L.tpm - 3) : 1), rim = !three && rnd(st) < sp.rim, base = (three ? sp.p3 : rim ? sp.pRim : sp.pMid) * f + (rim ? L.dr : L.dj), v = three ? 3 : 2;
      L.fga++; if (three) L.tpa++; L.exp += v * base;
      if (rnd(st) < clamp(base + h, 0.05, 0.92)) {
        made = v; L.fgm++; if (three) L.tpm++; L.pts += v; got += v;
        if (rnd(st) < 0.04) { L.fta++; L.exp += sp.pft; if (rnd(st) < sp.pft) { L.ftm++; L.pts++; got++; } }
      }
      X.last = L; L.heat = clamp(L.heat + (made ? HEAT_UP * L.hot : -HEAT_DN), HEAT_LO, HEAT_HI); X.floor.forEach(function (o) { o.turn += TURN * o.due; }); L.turn -= TURN; weigh(X, clutch);
      if (made || rnd(st) >= X.po) break;
      X.orebN++;   // the board, and another try
    }
    X.score += got; return got;
  }
  function playGame(st, a, b, aHome, big) {
    var A = takeFloor(st, a, big), B = takeFloor(st, b, big), P = leaguePar(st), pace = (coachStyle(a).pace * planPace(st, a) + coachStyle(b).pace * planPace(st, b)) / 2;
    var n = POSS * pace, edge = gameEdge(st, a, b, aHome, big) / KEEP, open = (teamLean(a) + teamLean(b) - 2 * P.lean) * LEAN_K, base = TEAM_PTS * pace + open, ot = 0, gw = null, two = [A, B], seg, i;
    A.pt = clamp((12.5 - avgSmart(A.lines) * 3 + PRESS_TOV * B.press) / n, 0.06, 0.22); B.pt = clamp((12.5 - avgSmart(B.lines) * 3 + PRESS_TOV * A.press) / n, 0.06, 0.22);
    faceUp(A, B, P); faceUp(B, A, P); setTouch(A, base + edge / 2, n); setTouch(B, base - edge / 2, n);
    two.forEach(function (X) { X.chase = COAST * clamp(0.5 + X.hustle / 100, 0.7, 1.4); X.coast = COAST * clamp(1.5 - X.calm / 100, 0.6, 1.3); });
    var first = rnd(st) < 0.5 ? 0 : 1, stretch = function (mins, mode, end, over) {
      var trips = n * mins / 48 + A.carry, N = Math.floor(trips); A.carry = trips - N; if (over) N = Math.max(5, N);
      setFloor(A, mins, mode); setFloor(B, mins, mode);
      for (i = 0; i < N; i++) for (var h = 0; h < 2; h++) {
        var X = two[(first + h) % 2], O = two[(first + h + 1) % 2], lead = X.score - O.score, left = (N - i) * mins / N, got = trip(st, X, lead, end && left <= 3.5 && Math.abs(lead) <= 6, end);
        if (end && got && lead <= 0 && lead + got > 0) gw = i >= N - 1 ? { id: X.last.id, t: X === A ? 0 : 1, buzzer: h === 1 } : null;   // the shot that won it, if nobody answers
        else if (gw && got && X !== two[gw.t] && lead + got >= 0) gw = null;
      }
    };
    for (seg = 0; seg < SEG; seg++) {
      var gap = Math.abs(A.score - B.score);
      stretch(48 / SEG, seg === SEG - 1 ? gap >= MOP_UP ? -1 : gap <= CLOSE ? 1 : 0 : seg === SEG - 2 && gap >= MOP_UP + 8 ? -1 : 0, seg === SEG - 1);
    }
    while (A.score === B.score) { ot++; gw = null; A.carry = 0; stretch(5, 1, true, true); if (ot > 8 && A.score === B.score) { A.score++; A.lines[0].ftm++; A.lines[0].fta++; A.lines[0].pts++; } }
    two.forEach(function (X) {
      var m = roundTo(X.lines.map(function (L) { return L.t; }), 240 + 25 * ot); X.lines.forEach(function (L, j) { L.min = m[j]; });
      // a man with a shot or two in a stretch that rounds to nothing was out there
      X.lines.forEach(function (L) { if (!L.min && (L.fga || L.fta)) { var big1 = X.lines.reduce(function (q, x) { return x.min > q.min ? x : q; }); big1.min--; L.min = 1; } });
      var s = X.sum = { fga: 0, fgm: 0, tpa: 0, ftx: 0, tov: 0, oreb: 0 }; X.lines.forEach(function (L) { s.fga += L.fga; s.fgm += L.fgm; s.tpa += L.tpa; s.ftx += L.fta - L.ftm; });
    });
    boxPhase2(st, A, B); boxPhase2(st, B, A);
    boxPM(st, A.lines, A.score - B.score, a); boxPM(st, B.lines, B.score - A.score, b);
    var won = A.score > B.score ? 0 : 1; if (gw && gw.t !== won) gw = null;
    return { a: A.score, b: B.score, ot: ot, box: { a: A.lines, b: B.lines }, gw: gw, edge: edge * KEEP };
  }
  // ---- v132: simming the rest of a game that was being watched or played live (Shine: "when I watch a game for like 2 minutes
  // and I sim it, it makes players have crazy stat lines"). The rest is a season-simulator game, never the live engine run to
  // the end at 12-minute quarters: that one kept the ten starters on the floor for 48 minutes and fed one man (70 a night).
  // What was seen stays: every point, board and assist of it. It only counts for the minutes it really took.
  //
  // liveAt: where a live game stands in a full-length one. A 3-minute quarter that is half over is half a 12-minute one, so
  // there are minutes nobody saw. They are played at the league's pace, and the lead grows with the square root of the
  // length (as in match.js), not with the length: 9-0 after two minutes is a good start, not 36-0.
  function liveAt(st, a, b, L) {
    var q = L.qlen || 720, oq = Math.max(60, Math.round(q * 5 / 12)), over = L.quarter > 4, ot = over ? Math.max(1, L.quarter - 4) : 0;
    var seen = over ? 4 * q + (ot - 1) * oq + (oq - L.clock) : (L.quarter - 1) * q + (q - L.clock);
    var at = over ? 2880 + (ot - 1) * 300 + (1 - L.clock / oq) * 300 : seen / (4 * q) * 2880, full = 2880 + ot * 300;
    seen = clamp(seen, 0, full); at = clamp(at, seen, full);
    var pace = (coachStyle(a).pace * planPace(st, a) + coachStyle(b).pace * planPace(st, b)) / 2;
    var fill = (TEAM_PTS - 2) * pace / 2880 * (at - seen), lead = (L.score[0] - L.score[1]) * (Math.sqrt(at / Math.max(1, seen)) - 1) / 2;
    if (over) lead = 0;   // it was level after four quarters
    return { seen: seen, at: at, full: full, ot: ot, pace: pace, a: L.score[0] + Math.max(0, Math.round(fill + lead)), b: L.score[1] + Math.max(0, Math.round(fill - lead)) };
  }
  // the rest of a game between two league teams that was only being watched. L: { score: [home, away], quarter, clock, qlen,
  // players: [{ id, team: 0 home / 1 away, line, sec }] }. Nothing is recorded here: cmWatched / playSlateGame take `box`, so
  // the box score on the screen is the one that goes in the books.
  var LIVE_KEYS = ['pts', 'oreb', 'reb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta'];
  function simRestOfGame(st, homeId, awayId, L, seed) {
    var a = team(st, homeId), b = team(st, awayId); if (!a || !b || a === b || !L) return null;
    var rng0 = st.rng; st.rng = (seed == null ? Math.floor(Math.random() * 4294967296) : seed) >>> 0;   // its own dice: an exhibition changes nothing in the save
    try {
      var N = liveAt(st, a, b, L), w = 1 - N.at / N.full, len = N.full / 2880, po = st.phase === 'playoffs', g = simGame(st, a, b, true, po);
      // the rest of the score: the favourite's edge goes with the time left, the luck of the night with its square root
      var edge = gameEdge(st, playing(st, a), playing(st, b), true, po), tot = (g.a + g.b) * w * len;
      var mar = edge * w + (g.a - g.b - edge) * Math.sqrt(w);
      var sa = N.a + Math.max(0, Math.round((tot + mar) / 2)), sb = N.b + Math.max(0, Math.round((tot - mar) / 2));
      if (sa === sb) { if (chance(st, simOdds(st, a, b, true, po))) sa += 2; else sb += 2; }
      var part = 1 - N.seen / N.full, margin = Math.abs(sa - sb), G = N.full / 60, live = [{}, {}];
      (L.players || []).forEach(function (p) { if (live[p.team]) live[p.team][p.id] = p; });
      var side = function (t, k, pts) {
        var on = playing(st, t).roster, S = { t: t, pts: pts, plan: teamPlan(st, t), list: t.roster.filter(function (x) { return on.indexOf(x) >= 0 || live[k][x.id]; }), starters: startersOf(on, null), part: part };
        // the minutes still to play: each man's for the whole night, less what he has played. Who sat until now plays more
        var mins = rotation(st, S.list, S.starters, G, 0, margin, null).mins, room = G * part, need = 5 * room, sum = 0, i, f;
        S.list.forEach(function (x) { var l = live[k][x.id]; mins[x.id] = clamp((mins[x.id] || 0) - (l ? (l.sec || 0) / 60 : 0), 0, room); });
        for (i = 0; i < 12; i++) {
          sum = 0; S.list.forEach(function (x) { sum += mins[x.id]; });
          if (sum <= 0 || Math.abs(sum - need) < 0.01) break;
          f = need / sum; S.list.forEach(function (x) { mins[x.id] = Math.min(room, mins[x.id] * f); });
        }
        S.given = mins; return S;
      };
      var A = boxPhase1(st, side(a, 0, sa - L.score[0]), 5 * G, margin), B = boxPhase1(st, side(b, 1, sb - L.score[1]), 5 * G, margin);
      boxSummary(st, A, B); boxSummary(st, B, A); boxPhase2(st, A, B); boxPhase2(st, B, A);
      var box = {}, lines = [A, B].map(function (X, k) {
        var sec = {}, whole;
        X.lines.forEach(function (l) {
          var p = live[k][l.id]; sec[l.id] = l.min * 60 + (p ? p.sec || 0 : 0);
          if (p && p.line) LIVE_KEYS.forEach(function (key) { l[key] += p.line[key] || 0; });
          l.pm = p && p.pm || 0;
        });
        // v138: what was seen counts as it happened, the rest of the margin is shared by the men who played the rest
        var seenPM = {}, rest = X.lines.filter(function (l) { return l.min > 0; }); X.lines.forEach(function (l) { seenPM[l.id] = l.pm; });
        boxPM(st, rest, (k ? sb - sa : sa - sb) - (k ? L.score[1] - L.score[0] : L.score[0] - L.score[1]), X.side.t); X.lines.forEach(function (l) { l.pm = seenPM[l.id] + (rest.indexOf(l) >= 0 ? l.pm : 0); });
        whole = floorMinutes(X.side.list, sec) || {}; X.lines.forEach(function (l) { l.min = whole[l.id] || 0; });
        box[X.side.t.id] = X.lines.filter(function (l) { return l.min > 0; }).map(function (l) { return [l.id].concat(lineArr(l)); });
        return X.lines.filter(function (l) { return l.min > 0; });
      });
      return { home: sa, away: sb, ot: N.ot, from: [N.a, N.b], lines: { home: lines[0], away: lines[1] }, box: box };
    } finally { st.rng = rng0; }
  }
  // a finished box score in its compact form (rows of [id, ...STAT_KEYS]) back into the lines gameBox makes, or null
  function boxLines(box, t, pts) {
    var rows = box && box[t.id]; if (!Array.isArray(rows) || !rows.length) return null;
    var sum = 0, out = rows.map(function (r) {
      var x = t.roster.filter(function (p) { return p.id === r[0]; })[0], l = { pl: x, id: r[0] }; if (!x) return null;
      STAT_KEYS.forEach(function (k, i) { l[k] = +r[i + 1] || 0; }); l.dreb = l.reb - l.oreb; sum += l.pts; return l;
    });
    return sum === pts && out.every(Boolean) ? out : null;
  }
  function meBoxEntry(st) {
    var p = st.player;
    return { id: 'me', isMe: true, name: p.name, pos: p.position, attrs: p.attrs, look: p.look, ovr: ovr(p), ib: p.ib || 0, eye: p.eye || 0, number: p.number, traits: p.traits || makeTraits('normal'), gene: !!p.gene };
  }
  function myMinutesPlan(st) {   // what your coach has you down for: your role, and how much he trusts you
    var role = myRole(st), FOm = FOMod(), tr = FOm && st.fo ? FOm.minutesBonus(st) : 0;
    return (role === 'Star' ? 34 : role === 'Bench' ? 27 : 31) + tr;
  }
  function myMinutes(st, ot) { return clamp(Math.round(myMinutesPlan(st) + gauss(st) * 2 + (ot || 0) * 3), 16, 44); }
  // a team's plan for its next game: five rows { pos, starter, backup, third }, each man { id, name, pos, ovr, min, share }
  // (min: his minutes of the 48 at that position; share: his part of the team's shots, yours left out: that is up to you)
  function teamRotation(st, teamId) {
    var t = team(st, teamId || st.player.teamId); if (!t) return null;
    var me = !st.commish && t.id === st.player.teamId ? meBoxEntry(st) : null, plan = teamPlan(st, t);
    var list = playing(st, t).roster.slice(), starters = startersOf(list, me ? me.pos : null);
    if (me) { list.push(me); starters[POSITIONS.indexOf(me.pos)] = me; }
    var R = rotation(null, list, starters, 48, me ? clamp(Math.round(myMinutesPlan(st)), 16, 44) : 0, 0, null, st.phase === 'playoffs'), tot = 0, share = {};
    var sh = shareOut(list.filter(function (x) { return R.mins[x.id] > 0; }).map(function (x) { return { pl: x, min: R.mins[x.id], w: R.mins[x.id] * shotRate(x, plan) }; }), plan ? plan.cap : SHARE_CAP, plan).filter(function (o) { return !o.pl.isMe; });
    sh.forEach(function (o) { tot += o.w; });
    sh.forEach(function (o) { share[o.pl.id] = tot > 0 ? o.w / tot : 0; });
    var man = function (x) { return x ? { id: x.id, name: x.name, pos: apos(x), ovr: x.ovr, isMe: !!x.isMe, min: R.mins[x.id] || 0, share: share[x.id] || 0 } : null; };
    return POSITIONS.map(function (pos, i) { return { pos: pos, starter: man(R.chart.start[i]), backup: man(R.chart.back[i]), third: man(R.chart.third[i]) }; });
  }
  function lineArr(L) {
    var a = zline();
    a[SI.g] = L.min > 0 ? 1 : 0; a[SI.gs] = L.gs; a[SI.min] = L.min; a[SI.pts] = L.pts; a[SI.oreb] = L.oreb; a[SI.reb] = L.reb;
    a[SI.ast] = L.ast; a[SI.stl] = L.stl; a[SI.blk] = L.blk; a[SI.tov] = L.tov; a[SI.fgm] = L.fgm; a[SI.fga] = L.fga;
    a[SI.tpm] = L.tpm; a[SI.tpa] = L.tpa; a[SI.ftm] = L.ftm; a[SI.fta] = L.fta; a[SI.pm] = L.pm || 0;
    return a;
  }
  // the player's current-season holder (an older one is archived first)
  function seasonStats(st, p) {
    if (p.sx && p.sx.s !== st.season) archiveStats(p);
    if (!p.sx) p.sx = { s: st.season, t: null, r: zline(), p: null };
    return p.sx;
  }
  function archiveStats(p) {
    var x = p.sx;
    if (!x) return;
    if ((x.r && x.r[0]) || (x.p && x.p[0])) {
      p.cx = p.cx || [];
      var row = { s: x.s, t: x.t, r: x.r };
      if (x.p && x.p[0]) row.p = x.p;
      p.cx.push(row);
    }
    p.sx = null;
  }
  function credit(st, p, teamId, arr, po, gl) {
    if (!arr[SI.g]) return;
    if (p !== st.player && st.fo) { var Fc = FOMod(); if (Fc) Fc.leagueGame(st, p, arr, po, gl ? gl[4] : 0); }   // v24: every coach watches his players
    var x = seasonStats(st, p);
    x.t = teamId;
    if (po) x.p = addLine(x.p || zline(), arr); else addLine(x.r, arr);
    histDo('game', st, p, teamId, arr, po, gl ? gl[2] : st._opp);
    if (gl) { p.gl = p.gl || []; p.gl.unshift(gl.concat(arr)); if (p.gl.length > GAME_LOG_N) p.gl.length = GAME_LOG_N; }
  }
  // record one side's box: every league player (and you) gets the game in their season line + recent games
  function recordSide(st, t, lines, opp, home, us, them, po) {
    st._opp = opp.id;
    lines.forEach(function (L) {
      var arr = lineArr(L), who = L.pl.isMe ? st.player : L.pl;
      credit(st, who, t.id, arr, po, L.pl.isMe ? null : [st.season, po ? 1 : 0, opp.id, home ? 1 : 0, us > them ? 1 : 0, us, them]);
    });
    delete st._opp; impactGame(st, t, lines, us > them, po); refreshTeam(t);   // v138
  }
  function boxRows(lines) {   // compact copy for your game log (names kept: players retire)
    return lines.map(function (L) { var x = L.pl; return [x.id, x.name, normPos(x.pos || x.position), x.number].concat(lineArr(L)); });
  }
  // AI vs AI: called by simWeek / simMatch
  function recordAIGame(st, a, b, r, aHome, po, box) {   // box: the one that was on the screen (simRestOfGame), if there is one
    try {
      var chanceA = r.p != null ? r.p : simOdds(st, a, b, aHome, po), la = boxLines(box, a, r.a), lb = boxLines(box, b, r.b), bx = la && lb ? { a: la, b: lb } : r.box || gameBox(st, { t: a, pts: r.a }, { t: b, pts: r.b }, 0);
      recordSide(st, a, bx.a, b, aHome, r.a, r.b, po);
      recordSide(st, b, bx.b, a, !aHome, r.b, r.a, po);
      settle(st, a, b, r, bx.a, bx.b, chanceA, po);
      if (st._cap) st._cap.push({ a: a.id, b: b.id, home: aHome ? 1 : 0, sa: r.a, sb: r.b, po: po ? 1 : 0, top: [capTop(bx.a), capTop(bx.b)], tm: [capTeam(bx.a), capTeam(bx.b)] });
    } catch (e) { if (typeof console !== 'undefined') console.warn('box score', e); }
  }
  // v21 (Dynamite): what the studio show keeps of a finished game: each side's best line and the team totals
  function capTop(lines) {
    var best = null; lines.forEach(function (L) { if (!best || L.pts > best.pts || (L.pts === best.pts && (L.reb + L.ast) > (best.reb + best.ast))) best = L; });
    return best ? [best.pl.isMe ? 'me' : best.pl.id, best.pl.name, best.pts, best.reb, best.ast, best.fgm, best.fga] : null;
  }
  function capTeam(lines) {
    var t = [0, 0, 0, 0, 0, 0, 0, 0];   // fgm, fga, tpm, tpa, reb, ast, tov, bench points
    lines.forEach(function (L) { t[0] += L.fgm || 0; t[1] += L.fga || 0; t[2] += L.tpm || 0; t[3] += L.tpa || 0; t[4] += L.reb || 0; t[5] += L.ast || 0; t[6] += L.tov || 0; if (!L.gs) t[7] += L.pts || 0; });
    return t;
  }
  var nodeTw = null;
  function TwMod() {
    if (typeof window !== 'undefined') return (window.HR && window.HR.Tweeter) || null;
    if (nodeTw === null) { try { nodeTw = require('./tweeter.js'); } catch (e) { nodeTw = false; } }
    return nodeTw || null;
  }
  var nodeDyn = null;
  var nodeDays = null;
  function DaysMod() {
    if (typeof window !== 'undefined') return (window.HR && window.HR.Days) || null;
    if (nodeDays === null) { try { nodeDays = require('./days.js'); } catch (e) { nodeDays = false; } }
    return nodeDays || null;
  }
  var nodeEn = null;
  function EnMod() {
    if (typeof window !== 'undefined') return (window.HR && window.HR.Endorse) || null;
    if (nodeEn === null) { try { nodeEn = require('./endorse.js'); } catch (e) { nodeEn = false; } }
    return nodeEn || null;
  }
  function DynMod() {
    if (typeof window !== 'undefined') return (window.HR && window.HR.Dynamite) || null;
    if (nodeDyn === null) { try { nodeDyn = require('./dynamite.js'); } catch (e) { nodeDyn = false; } }
    return nodeDyn || null;
  }
  function deskUpdate(st) {
    var Co = ColMod(); if (Co) Co.tick(st);   // v103: the college season moves with the pro calendar
    try {
      var desk = DynMod();
      if (desk && desk.updateLeague) desk.updateLeague(st, Sim);
    } catch (err) { if (typeof console !== 'undefined') console.warn('Dynamite league update', err); }
  }
  // v32 (Shine: "I want the league to be alive without you"): what happens before every game of yours, whether you
  // opened the hub, watched the show or simmed straight through: the desk writes (and airs) tonight's pregame, picks and
  // bets on the record, and Tweeter writes the days since the last game. Both are keyed, so a second call does nothing.
  function leagueBefore(st) {
    if (!st || !st.player || !st.league) return;
    try { var DM = DynMod(); if (DM && DM.prepare) DM.prepare(st); } catch (e) { if (typeof console !== 'undefined') console.warn('dynamite', e); }
    try { var TW = TwMod(); if (TW && TW.sync) TW.sync(st); } catch (e2) { if (typeof console !== 'undefined') console.warn('tweeter', e2); }
  }
  // the offseason has no games, so the front office's moves are written up as they happen
  function leagueSummer(st) {
    if (!st || !st.player || !st.league) return;
    try { var TW = TwMod(); if (TW && TW.sync) TW.sync(st); } catch (e) { if (typeof console !== 'undefined') console.warn('tweeter', e); }
  }
  // v145: what everybody's line will about look like, before there are games to go by (compare.js, a new league's first
  // nights). A few games between neighbours on a copy with its own dice: nothing in the league changes. { id: per-game line }
  function sketchLines(st) {
    var s2 = Object.create(st), T = st.league.teams, acc = {}; s2.rng = 20260145;
    for (var r = 1; r <= 3; r++) for (var i = 0; i < T.length; i++) {
      var a = T[i], b = T[(i + r) % T.length], pa = Math.round(108 + gauss(s2) * 8), pb = Math.round(107 + gauss(s2) * 8), B = gameBox(s2, { t: a, pts: pa }, { t: b, pts: pb === pa ? pb - 1 : pb }, 0);
      B.a.concat(B.b).forEach(function (L) { if (L.min > 0 && !L.pl.isMe) addLine(acc[L.pl.id] = acc[L.pl.id] || zline(), lineArr(L)); });
    }
    Object.keys(acc).forEach(function (id) { acc[id] = avgOf(acc[id]); });
    return acc;
  }
  function seasonAvg(st, p) {   // this season's per-game line of a league player or of you (null before a first game)
    if (p && p.isMe) p = st.player;
    var x = p && p.sx && p.sx.s === st.season ? p.sx.r : null;
    return x && x[0] ? avgOf(x) : null;
  }
  // your game: called by applyResult with the finished session
  function recordMyGame(st, s, po) {
    var known = function (t) {
      var o = {};
      Object.keys(s.box).forEach(function (id) { var b = s.box[id]; if (t.roster.indexOf(b.pl) >= 0) o[id] = b.pts; });
      return o;
    };
    var us = { t: s.my, pts: s.score.us, known: known(s.my), myLine: s.sat ? null : s.myLine, big: po, plan: s.gplan && s.gplan.us, meMin: s.sat || !s.meMin ? null : s.meMin };
    var them = { t: s.opp, pts: s.score.them, known: known(s.opp), big: po, plan: s.gplan && s.gplan.them };
    var bx = gameBox(st, us, them, s._ot || 0, s.floorSec || null, s.floorSec ? s.floorPM : null);
    settle(st, s.my, s.opp, { a: s.score.us, b: s.score.them }, bx.a, bx.b, chanceOf(gameEdge(st, s.my, playing(st, s.opp), s.home, po) + (s.usRating - s.my.rating) * EDGE_K), po);   // v164
    recordSide(st, s.my, bx.a, s.opp, s.home, s.score.us, s.score.them, po);
    recordSide(st, s.opp, bx.b, s.my, !s.home, s.score.them, s.score.us, po);
    var mine = bx.a.filter(function (L) { return L.pl.isMe; })[0];
    st._capMine = { top: [capTop(bx.a), capTop(bx.b)], tm: [capTeam(bx.a), capTeam(bx.b)] };   // v21: for the studio show
    st.gameLog = st.gameLog || [];
    var entry = { s: st.season, po: po ? 1 : 0, label: s.label, opp: s.opp.id, home: s.home ? 1 : 0, us: s.score.us, them: s.score.them,
      sat: s.sat ? 1 : 0, line: mine ? lineArr(mine) : null, box: { us: boxRows(bx.a), them: boxRows(bx.b) } };
    st.gameLog.push(entry);
    return { mine: mine, entry: entry };
  }

  // ---- views for the UI
  function avgOf(line) {
    if (!line) return null;
    var g = line[SI.g] || 0, v = function (k) { var x = line[SI[k]]; return x == null || !g ? null : Math.round(x / g * 10) / 10; };
    var pct = function (m, a) { var M = line[SI[m]], A = line[SI[a]]; return M == null || A == null ? null : A ? Math.round(M / A * 1000) / 10 : 0; };
    var o = { g: g, gs: line[SI.gs], min: v('min'), pts: v('pts'), oreb: v('oreb'), reb: v('reb'), ast: v('ast'), stl: v('stl'), blk: v('blk'), tov: v('tov'),
      fgm: v('fgm'), fga: v('fga'), fgp: pct('fgm', 'fga'), tpm: v('tpm'), tpa: v('tpa'), tpp: pct('tpm', 'tpa'), ftm: v('ftm'), fta: v('fta'), ftp: pct('ftm', 'fta'), pm: v('pm') };
    o.dreb = o.reb != null && o.oreb != null ? Math.round((o.reb - o.oreb) * 10) / 10 : null;
    return o;
  }
  function totOf(line) {
    if (!line) return null;
    var o = {}; STAT_KEYS.forEach(function (k, i) { o[k] = line[i]; });
    o.dreb = o.reb != null && o.oreb != null ? o.reb - o.oreb : null;
    var pct = function (m, a) { return m == null || a == null ? null : a ? Math.round(m / a * 1000) / 10 : 0; };
    o.fgp = pct(o.fgm, o.fga); o.tpp = pct(o.tpm, o.tpa); o.ftp = pct(o.ftm, o.fta);
    return o;
  }
  function abbrOf(st, id) { var t = id && team(st, id); return t ? t.abbr : '—'; }
  // career view: { season, year, cur {reg, po}, seasons [...], career, poSeasons, poCareer, games, generated }
  function playerStats(st, id) {
    var p = id === 'me' || (id && id.isMe) ? st.player : findPlayer(st, id && id.id ? id.id : id);
    if (!p) {
      var retired = findRetired(st, id && id.id ? id.id : id);
      if (retired && retired.hof) p = retired;
    }
    if (!p) return null;
    var isMe = p === st.player, rows = (p.cx || []).slice();
    if (p.sx && p.sx.s !== st.season) rows.push({ s: p.sx.s, t: p.sx.t, r: p.sx.r, p: p.sx.p });
    var cur = p.sx && p.sx.s === st.season ? p.sx : null;
    var all = rows.concat(cur ? [{ s: cur.s, t: cur.t, r: cur.r, p: cur.p, cur: true }] : []);
    var reg = all.filter(function (x) { return x.r && x.r[0]; }), po = all.filter(function (x) { return x.p && x.p[0]; });
    var sumOf = function (list, k) { var acc = zline(); list.forEach(function (x) { addLine(acc, x[k]); }); return acc; };
    var view = function (x, k) { return { season: x.s, year: yearOf(x.s), teamId: x.t, abbr: abbrOf(st, x.t), cur: !!x.cur, gen: !!x.g, avg: avgOf(x[k]), tot: totOf(x[k]) }; };
    var careerAvg = function (list, k) {   // per field over the seasons where it is known
      if (!list.length) return null;
      var o = avgOf(sumOf(list, k)), known = function (i) { return list.filter(function (x) { return x[k][i] != null; }); };
      STAT_KEYS.forEach(function (key, i) {
        if (o[key] == null && key !== 'g' && key !== 'gs') {
          var ks = known(i), acc = zline(); ks.forEach(function (x) { addLine(acc, x[k]); });
          var av = avgOf(acc); if (av && ks.length) o[key] = av[key];
        }
      });
      ['fgp', 'tpp', 'ftp'].forEach(function (pk) {
        if (o[pk] != null) return;
        var mk = { fgp: ['fgm', 'fga'], tpp: ['tpm', 'tpa'], ftp: ['ftm', 'fta'] }[pk], m = 0, a = 0;
        list.forEach(function (x) { var M = x[k][SI[mk[0]]], A = x[k][SI[mk[1]]]; if (M != null && A != null) { m += M; a += A; } });
        if (a) o[pk] = Math.round(m / a * 1000) / 10;
      });
      o.dreb = o.reb != null && o.oreb != null ? Math.round((o.reb - o.oreb) * 10) / 10 : o.dreb;
      o.g = list.reduce(function (s, x) { return s + (x[k][0] || 0); }, 0);
      o.gs = list.every(function (x) { return x[k][1] != null; }) ? list.reduce(function (s, x) { return s + x[k][1]; }, 0) : null;
      return o;
    };
    var games;
    if (isMe) {
      games = (st.gameLog || []).filter(function (g) { return g.s === st.season; }).slice().reverse().map(function (g, i, arr) {
        return { idx: (st.gameLog || []).indexOf(g), season: g.s, po: !!g.po, label: g.label, opp: abbrOf(st, g.opp), oppId: g.opp, home: !!g.home, win: g.us > g.them, us: g.us, them: g.them,
          sat: !!g.sat, line: g.line ? totOf(g.line) : null };
      });
    } else {
      games = (p.gl || []).map(function (g) {
        return { season: g[0], po: !!g[1], opp: abbrOf(st, g[2]), oppId: g[2], home: !!g[3], win: !!g[4], us: g[5], them: g[6], line: totOf(g.slice(7)) };
      });
    }
    return { id: isMe ? 'me' : p.id, isMe: isMe, season: st.season, year: yearOf(st.season), keys: STAT_KEYS.slice(),
      cur: { reg: cur && cur.r && cur.r[0] ? avgOf(cur.r) : null, po: cur && cur.p && cur.p[0] ? avgOf(cur.p) : null,
        teamId: cur ? cur.t : null, totReg: cur && cur.r ? totOf(cur.r) : null },
      seasons: reg.map(function (x) { return view(x, 'r'); }), career: careerAvg(reg, 'r'),
      poSeasons: po.map(function (x) { return view(x, 'p'); }), poCareer: careerAvg(po, 'p'),
      generated: reg.some(function (x) { return x.g; }), games: games };
  }
  // one of your games, full box score (idx into st.gameLog; default: the latest)
  function boxScore(st, idx) {
    var log = st.gameLog || [];
    var g = log[idx == null ? log.length - 1 : idx];
    if (!g) return null;
    var me = team(st, st.player.teamId), side = function (rows, tid) {
      return rows.map(function (r) { return { id: r[0], name: r[1], pos: r[2], number: r[3], isMe: r[0] === 'me', line: totOf(r.slice(4)) }; })
        .sort(function (a, b) { return (b.line.gs - a.line.gs) || (b.line.min - a.line.min); });
    };
    var myT = st.player.career && st.player.career.seasons ? (st.player.career.seasons.filter(function (x) { return x.season === g.s; })[0] || {}).teamId : null;
    return { idx: log.indexOf(g), season: g.s, year: yearOf(g.s), po: !!g.po, label: g.label, home: !!g.home, sat: !!g.sat,
      us: { teamId: myT || me.id, abbr: abbrOf(st, myT || me.id), pts: g.us, rows: side(g.box.us) },
      them: { teamId: g.opp, abbr: abbrOf(st, g.opp), pts: g.them, rows: side(g.box.them) } };
  }
  // league leaders by real per-game stats (min games: half the team's games so far)
  function statLeaders(st, key, n) {
    var all = [], gmax = 0;
    st.league.teams.forEach(function (t) { gmax = Math.max(gmax, t.w + t.l); });
    var need = Math.max(1, Math.floor(gmax / 2)), push = function (p, t, isMe) {
      var x = p.sx && p.sx.s === st.season ? p.sx.r : null;
      if (!x || (x[0] || 0) < need) return;
      var a = avgOf(x);
      if (a[key] == null) return;
      all.push({ id: isMe ? 'me' : p.id, isMe: isMe, name: p.name, teamId: t.id, abbr: t.abbr, val: a[key], g: a.g });
    };
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { push(p, t, false); }); });
    if (!st.commish) push(st.player, myTeam(st), true);
    all.sort(function (a, b) { return b.val - a.val; });
    return all.slice(0, n || 10);
  }

  // ---- generated careers: the league's top 25 arrive with a believable past (contract v9)
  function genHistory(st, p, t) {
    var C = CoachMod();
    var draft = clamp(Math.round(19.4 + rnd(st) * 2.6 - (skill(p) >= 88 ? 0.7 : 0)), 19, 22), n = p.age - draft;
    if (n <= 0) return 0;
    var path = [], o = skill(p);
    for (var a = p.age - 1; a >= draft; a--) {
      var na = a + 1, d = na <= 22 ? 3.2 : na <= 25 ? 1.7 : na <= 29 ? 0.4 : na <= 32 ? -1.3 : -3;
      o = clamp(o - d + gauss(st) * 1.1, 50, 99);
      path.unshift({ age: a, ovr: Math.round(o), s: st.season - (p.age - a) });
    }
    // teams: the last `yrs` seasons with this team, before that one to three other stops
    var yrsHere = Math.min(path.length, p.yrs || 0), others = st.league.teams.filter(function (x) { return x !== t && x.id !== st.player.teamId; });
    var stops = [], left = path.length - yrsHere;
    while (left > 0) { var len = Math.min(left, ri(st, 2, 5)); stops.unshift({ t: pick(st, others), n: len }); left -= len; }
    var teamFor = [];
    stops.forEach(function (x) { for (var i = 0; i < x.n; i++) teamFor.push(x.t); });
    for (var y = 0; y < yrsHere; y++) teamFor.push(t);
    p.cx = p.cx || [];
    var rows = [];
    path.forEach(function (h, i) {
      var tm = teamFor[i] || t;
      var clone = { id: p.id, name: p.name, pos: p.pos, look: p.look, attrs: copy(p.attrs), traits: p.traits, origin: p.origin, superstar: h.ovr >= 88, star: h.ovr >= 80 };
      if (h.ovr !== skill(p)) developAttrs(clone.attrs, p.look, p.pos, h.ovr, h.age, p.origin);
      clone.ovr = ovrFor(clone.attrs, clone.pos);
      var roster = t.roster.filter(function (x) { return x !== p; }).concat([clone]).sort(function (u, v) { return v.ovr - u.ovr; });
      var plan = null;
      try { plan = C ? C.analyze(roster, { style: t.coach && t.coach.styleId, coach: t.coach }) : null; } catch (e) { plan = null; }
      var fake = { roster: roster, coach: t.coach, id: t.id };
      var G = HIST_GAMES - (chance(st, 0.35) ? ri(st, 2, h.age >= 31 ? 30 : 20) : 0), acc = zline();   // the league's 82-game seasons before you arrived
      var starters = startersOf(roster, null), N = Math.min(G, 10);   // 10 sample games, scaled to the season
      for (var gi = 0; gi < N; gi++) {
        var pts = Math.round((101 + gauss(st) * 9) * ((coachStyle(t).pace || 1)));
        var side = { t: fake, list: roster, starters: starters, pts: pts, known: {}, myLine: null, plan: plan };
        var B = boxPhase1(st, side, 240, Math.abs(gauss(st) * 10));
        boxSummary(st, B);
        var oppSum = { sum: { fga: Math.round(pts / 1.2), fgm: Math.round(pts / 2.55), tpa: Math.round(pts / 3.1) }, orebN: ri(st, 8, 12), tovN: ri(st, 10, 15) };
        boxPhase2(st, B, oppSum);
        var L = B.lines.filter(function (x) { return x.pl === clone; })[0];
        if (L && L.min > 0) addLine(acc, lineArr(L));
      }
      if (acc[0]) {
        var f = G / N;
        for (var k = 0; k < NSK; k++) acc[k] = Math.round(acc[k] * f);
        acc[SI.pm] = null;   // nobody kept it
        rows.push({ s: h.s, t: tm.id, r: acc, g: 1 });
      }
    });
    p.cx = rows.concat(p.cx);
    p.hist = 1;
    return rows.length;
  }
  function seedCareers(st) {
    var all = [];
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { all.push({ p: p, t: t }); }); });
    all.sort(function (a, b) { return b.p.ovr - a.p.ovr; });
    all.slice(0, HIST_TOP).forEach(function (x) { if (!x.p.hist) genHistory(st, x.p, x.t); });
  }
  // old saves: league players get this season's games so far (from their team's record), your past seasons keep
  // what was tracked (points, boards, assists, steals, blocks) and the top 25 get their history
  function upgradeStatModel(st) {
    if (st.statModel === 1) {   // v9.1: generated past seasons were 24 games; they are 82-game seasons now (same averages)
      var resize = function (p) {
        (p.cx || []).forEach(function (x) {
          if (!x.g || !x.r || !x.r[0] || x.r[0] > 24) return;
          var G = HIST_GAMES - (x.r[0] < 24 ? Math.min(40, Math.round((24 - x.r[0]) * HIST_GAMES / 24)) : 0), f = G / x.r[0];
          for (var k = 0; k < NSK; k++) if (x.r[k] != null) x.r[k] = Math.round(x.r[k] * f);
          x.r[0] = G; x.r[1] = Math.min(G, x.r[1]);
        });
      };
      st.league.teams.forEach(function (t) { t.roster.forEach(resize); });
      st.statModel = STAT_MODEL;
      return;
    }
    st.league.teams.forEach(function (t) {
      var gp = (t.w || 0) + (t.l || 0);
      if (st.phase === 'offseason' && !gp) return;
      var plan = teamPlan(st, t), starters = startersOf(t.roster, null);
      for (var i = 0; i < gp; i++) {
        var pts = Math.round((100 + gauss(st) * 9) * (coachStyle(t).pace || 1));
        var side = { t: t, list: t.roster, starters: starters, pts: pts, known: {}, myLine: null, plan: plan };
        var B = boxPhase1(st, side, 240, Math.abs(gauss(st) * 10));
        boxSummary(st, B);
        boxPhase2(st, B, { sum: { fga: Math.round(pts / 1.2), fgm: Math.round(pts / 2.55), tpa: Math.round(pts / 3.1) }, orebN: ri(st, 8, 12), tovN: ri(st, 10, 15) });
        B.lines.forEach(function (L) { var arr = lineArr(L); if (arr[0]) credit(st, L.pl, t.id, arr, false, null); });
      }
    });
    var p = st.player, N = null;
    p.cx = p.cx || [];
    ((p.career && p.career.seasons) || []).forEach(function (e) {
      if (!e.gp) return;
      var r = [e.gp, N, N, e.pts || 0, N, e.reb || 0, e.ast || 0, e.stl || 0, e.blk || 0, N, N, N, N, N, N, N];
      if (e.season === st.season) {
        var sl = st.seasonLine || {};
        r = [sl.gp || e.gp, N, N, sl.pts || 0, N, sl.reb || 0, sl.ast || 0, sl.stl || 0, sl.blk || 0, N, sl.fgm || 0, sl.fga || 0, sl.tpm || 0, sl.tpa || 0, sl.ftm || 0, sl.fta || 0];
        p.sx = { s: st.season, t: e.teamId, r: r, p: null };
      } else p.cx.push({ s: e.season, t: e.teamId, r: r });
    });
    st.gameLog = st.gameLog || [];
    seedCareers(st);
    st.statModel = STAT_MODEL;
  }
  function archiveAll(st) {
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { if (p.sx && p.sx.s !== st.season) archiveStats(p); }); });
    if (st.player.sx && st.player.sx.s !== st.season) archiveStats(st.player);
  }

  // ------------------------------------------------------------------ Results & season flow
  // k (v11 live games): short quarters are graded as if your pace held for a full 12-minute-quarter game
  function gradeOf(L, win, k) {
    // v14 (Shine): good defence counts without a steal or a block. Staying in front until he gives it up (dstop), the
    // shots you made hard that missed (dfga - dfgm) against the ones that went in anyway, and the times you got beaten
    // (dbeat). Only live games have these; it moves a grade by about a step either way, no more.
    var dfn = 0.35 * (L.dstop || 0) + 0.3 * ((L.dfga || 0) - (L.dfgm || 0)) - 0.3 * (L.dfgm || 0) - 0.25 * (L.dbeat || 0);
    dfn = Math.max(-4, Math.min(5, dfn * (k > 0 ? k : 1)));
    var gs = (L.pts + 0.8 * L.reb + 1.3 * L.ast + 1.8 * (L.stl + L.blk) - 0.7 * (L.fga - L.fgm)) * (k > 0 ? k : 1) + (win ? 3 : 0) + dfn;
    return gs >= 32 ? 'A+' : gs >= 26 ? 'A' : gs >= 21 ? 'B+' : gs >= 16 ? 'B' : gs >= 12 ? 'C+' : gs >= 8 ? 'C' : 'D';
  }
  var GRADE_XP = { 'A+': 110, A: 92, 'B+': 78, B: 66, 'C+': 56, C: 48, D: 40 };

  // ---- v12 (Shine): fans + composure under pressure. Everyone loses a little composure for a bad first game, a missed
  // game-winner, missing easy shots in clutch time, or a bad game when it matters (big opponents, the playoff push, the
  // playoffs). The Chosen One's spotlight makes every one of those hit 3x as hard, until his composure reaches A (77):
  // then the spotlight is his for good. Fans grow with good games (and fame) and bring merch money every game.
  var SPOTLIGHT_X = 3, COMP_A = 77;
  // v31.1: the team's record (+1% a game at 18-6, -1% at 6-18) and your win streak (+0.5% for each straight win after the first, up to +4%)
  var FAN_MOM = 0.05, FAN_REC = 0.12, FAN_STREAK = 0.008, FAN_STREAK_MAX = 0.05;
  function fanWinBoost(st, win) {
    var out = { rec: 0, streak: 0, n: 0 };
    try {
      var t = myTeam(st), g = (t.w || 0) + (t.l || 0);
      if (g >= 4) out.rec = (t.w / g - 0.5) * FAN_REC;
      if (win) {
        var n = 1, sc = st.schedule || [];
        if (st.phase === 'regular') for (var i = sc.length - 1; i >= 0; i--) { var x = sc[i]; if (!x.played) continue; if (x.result && x.result.win) n++; else break; }
        out.n = n; out.streak = Math.min(FAN_STREAK_MAX, Math.max(0, n - 1) * FAN_STREAK);
      }
    } catch (e) { /* no team yet */ }
    return out;
  }
  // v31.2 (Shine): haters from the court, not only from Tweeter. A C or worse, a run of them, and a 3+ game losing streak
  // all add haters, and they pile up mostly when your team was supposed to be good and you're already established.
  // Good wins quiet them down a little. Haters lower your public image (endorse.js), which shoe brands and sponsors watch.
  var HATE_GRADE = { C: 4, D: 9 };
  function hatersFromGame(st, s, o) {
    var p = st.player, d = 0, why = [], bad = o.grade === 'C' || o.grade === 'D', h0 = Math.round(+p.haters || 0);
    p.badRun = bad ? (p.badRun || 0) + 1 : 0;
    var lose = 0;
    if (!o.win) {
      lose = 1;
      var sc = st.schedule || [];
      if (!s.playoff) for (var i = sc.length - 1; i >= 0; i--) { var x = sc[i]; if (!x.played) continue; if (x.result && !x.result.win) lose++; else break; }
    }
    if (bad) { d += HATE_GRADE[o.grade]; why.push('a ' + o.grade + ' game'); }
    if (p.badRun >= 2) { d += Math.min(20, 4 * (p.badRun - 1)); why.push(p.badRun + ' bad games in a row'); }
    if (lose >= 3) { d += Math.min(35, 7 * (lose - 2)); why.push(lose + '-game losing streak'); }
    if (!d) {
      if (o.win && (o.grade === 'A+' || o.grade === 'A' || o.grade === 'B+') && h0 > 0) { var cut = Math.min(h0, chanceRound(st, Math.max(1, h0 * 0.03) * seasonPace(st))); p.haters = h0 - cut; return { haters: p.haters, d: -cut, why: [] }; }
      return { haters: h0, d: 0, why: [] };
    }
    // a team that was supposed to win: ranked by team rating (top 8 of the league x2.2, top half x1.3, bottom 8 x0.5)
    var ex = 1;
    try {
      var me = myTeam(st), ts = st.league.teams.slice().sort(function (a, b) { return b.rating - a.rating; }), rk = ts.indexOf(me), n = ts.length;
      ex = rk < 8 ? 2.2 : rk < n / 2 ? 1.3 : rk >= n - 8 ? 0.5 : 1;
      if (ex > 1) why.push('a team that should be winning');
    } catch (e) { ex = 1; }
    // already established: more people watching, more people waiting for you to fail
    var est = clamp(0.4 + 0.55 * Math.log(Math.max(+p.fans || 0, 10000) / 25000) / Math.LN10 + (p.fame || 0) / 200, 0.4, 2.4);
    var tot = chanceRound(st, Math.max(1, d * ex * est * (s.playoff ? 1.5 : 1)) * seasonPace(st));
    p.haters = h0 + tot;
    return { haters: p.haters, d: tot, why: why };
  }
  function pressureResult(st, s, o) {
    var p = st.player, t = p.traits || (p.traits = makeTraits(p.origin || 'normal')), pr = s.press || {}, why = [], loss = 0, gain = 0;
    var bad = o.grade === 'D' || (o.grade === 'C' && !o.win), regN = (st.schedule || []).length;
    var topOpp = false;
    try { var rs = st.league.teams.map(function (x) { return x.rating; }).sort(function (a, b) { return b - a; }); topOpp = o.op && o.op.rating >= rs[4]; } catch (e) {}
    var big = !!s.playoff || topOpp || (st.phase === 'regular' && o.week && regN && o.week > regN - 6);
    if (o.first && bad) { loss += 2; why.push('a rough debut'); }
    if (big && bad) { loss += s.playoff ? 2 : 1; why.push(s.playoff ? 'a bad playoff game' : 'a bad game when it mattered'); }
    if (pr.gwMiss) { loss += 2 * pr.gwMiss; why.push(pr.gwMiss > 1 ? 'missed game-winners' : 'a missed game-winner'); }
    var em = Math.min(3, pr.easyMiss || 0);
    if (em) { loss += em; why.push(em > 1 ? em + ' easy misses in clutch time' : 'an easy miss in clutch time'); }
    var spot0 = p.spotlight === 'on';
    if (pr.gwMake) { gain += spot0 ? 2 : 1; why.push('the game-winner'); }
    else if (pr.cMake && (spot0 || rnd(st) < 0.35)) { gain += 1; why.push('delivering in the clutch'); }
    if (big && (o.grade === 'A' || o.grade === 'A+')) { gain += 1; why.push(s.playoff ? 'a big playoff game' : 'showing up in a big game'); }
    var spot = spot0, mult = spot && loss ? SPOTLIGHT_X : 1, before = trait(p, 'composure');
    var dc = gain - loss * mult;
    t.composure = clamp(Math.round(before + (dc < 0 ? -1 : 1) * chanceRound(st, Math.abs(dc) * seasonPace(st))), TRAIT_MIN, TRAIT_MAX);
    var delta = t.composure - before, freed = false;
    if (spot && t.composure >= COMP_A) {
      p.spotlight = 'won'; freed = true;
      addNews(st, 'THE SPOTLIGHT: ' + p.name + ' has nerves of steel now. The pressure doesn\'t touch him anymore');
    }
    // v119: the clutch gene is proven on the floor. Every shot of yours in the clutch window counts, for good
    var gene = null, BM = BadgeMod();
    if (BM && (pr.gwMake || pr.gwMiss || pr.cMake || pr.cMiss)) {
      var cr = p.clu || (p.clu = { gw: 0, mk: 0, ms: 0 });
      cr.gw += pr.gwMake || 0; cr.mk += (pr.cMake || 0) + (pr.gwMake || 0); cr.ms += (pr.cMiss || 0) + (pr.gwMiss || 0);
      if (!p.gene && BM.geneProof(cr).ok) { p.gene = 1; gene = 'new'; addNews(st, 'CLUTCH GENE: ' + p.name + ' keeps winning it at the end. The whole league knows who gets the last shot now'); }
    }
    // fans
    // v25.2: fans level off as they near FAN_CAP (they used to compound without limit over a long career)
    var FAN_CAP = 25000000, F = Math.min(FAN_CAP, p.fans != null ? +p.fans : Math.round(15000 + (p.fame || 0) * 3000));
    // v31.1 (Shine): "more exponential", and the team's record and win streaks push it. A winning team and a hot streak
    // add to every game's percentage; the bigger you already are, the faster it compounds, until it levels off near the cap.
    var gp = { 'A+': 0.05, A: 0.036, 'B+': 0.022, B: 0.011, 'C+': 0.003, C: -0.005, D: -0.014 }[o.grade] || 0;
    if (gp < 0 && spot) gp *= 2;
    var fw = fanWinBoost(st, o.win);
    var fr = (gp + (o.win ? 0.006 : -0.002) + (o.fame || 0) * 0.02 + fw.rec + fw.streak) * (s.playoff ? 2 : 1);
    if (spot && loss) fr -= 0.01 * loss;
    if (fr > 0) fr *= (1 + FAN_MOM * Math.max(0, Math.log(F / 20000) / Math.LN10)) * Math.max(0, 1 - F / FAN_CAP);
    var nf = Math.max(500, Math.min(FAN_CAP, Math.round(F * (1 + fr * seasonPace(st)))));
    p.fans = nf;
    var hz = hatersFromGame(st, s, o);
    return { composure: t.composure, delta: delta, loss: loss, mult: mult, gain: gain, why: why, freed: freed, spotlight: p.spotlight || null,
      fans: nf, fansDelta: nf - Math.round(F), merch: 0, haters: hz.haters, hatersDelta: hz.d, hatersWhy: hz.why, gene: gene };
  }
  function applyResult(st, s) {
    var p = st.player, me = s.my, op = s.opp, us = s.score.us, them = s.score.them, win = us > them, L = s.myLine;
    var firstGame = st.season === 1 && st.phase === 'regular' && !(st.seasonLine && st.seasonLine.gp);
    var g = nextGame(st), valid = g && (st.season + ':' + st.phase + ':' + g.week) === s.key;
    if (!s.sat && !s.live) { // a little background work on the glass / ball movement so box lines look real
      var pos = p.position, a = p.attrs;
      L.reb += Math.max(0, Math.round(rebPer36(p) * 0.4 + gauss(st) * 0.8));
      L.ast += Math.max(0, Math.round((pos === 'PG' ? 2 : pos === 'SG' ? 0.8 : 0.4) + gauss(st) * 0.7 + (a.pass - 55) / 25));
    }
    // v50 (Shine): a MyCareer game is graded like 2K, by the teammate grade you earned play by play
    var grade = s.sat ? '-' : s.live && s.tg && s.tg.letter ? s.tg.letter : gradeOf(L, win, s.live ? s.gradeK : 1);
    var topO = s._top('them'), topU = s._top('us');
    var oppStar = topO ? topO.pl : op.roster[0], oppTop = topO ? topO.pts : 0;
    var mvp = !s.sat && win && (L.pts >= oppTop || grade === 'A+' || grade === 'A');
    var FOa = FOMod(), xp = 0, fame = 0, big = 0, lv = null;   // v35: no coins. Salary and bonuses are held until payday (money.js onGame)
    if (!s.sat) {
      xp = GRADE_XP[grade] + (win ? 12 : 0);
      if (s.playoff) xp = xp * 1.4;
      xp = xpAmt(st, xp);
      fame = (grade === 'A+' && chance(st, 0.6) ? 1 : 0) + (mvp && chance(st, 0.3) ? 1 : 0) + (L.pts >= 30 ? 1 : 0) + (s.playoff && win ? 1 : 0);
      big = fame; fame = chanceRound(st, fame * seasonPace(st));
    }
    var vs = (s.home ? 'vs ' : '@ ') + op.city + ' ' + op.name;
    var oppStarName = oppStar.superstar && oppStar.nickname ? oppStar.nickname : (oppStar.last || sur(oppStar.name));
    var text = (win ? 'WIN ' : 'LOSS ') + us + '-' + them + ' ' + vs + '. ' +
      (s.sat ? 'You sat this one out.' + (topU ? ' ' + (topU.pl.last || sur(topU.name)) + ' led the way with ' + topU.pts + '.' : '')
        : 'You: ' + L.pts + ' pts, ' + L.reb + ' reb, ' + L.ast + ' ast.' + (mvp ? ' Player of the Game!' : '')) +
      ' ' + oppStarName + ' had ' + oppTop + ' for the ' + op.name + '.';
    var result = { us: us, them: them, win: win, myLine: copy(L), grade: grade, xp: xp, fame: fame, mvp: mvp,
      text: text, sat: s.sat, levelUp: null, label: s.label, pay: null,
      oppTop: topO ? { name: oppStar.name, pts: oppTop, id: oppStar.id } : null,
      teamTop: topU ? { name: topU.pl.name, pts: topU.pts, id: topU.pl.id } : null };
    if (!valid) return result; // stale session (game already played) — do not double-record

    // contract v9: full box score for both teams; your minutes and turnovers come from it
    try {
      var bx = recordMyGame(st, s, st.phase === 'playoffs');
      if (bx.mine) { L.min = bx.mine.min; L.tov = bx.mine.tov; L.oreb = bx.mine.oreb; L.pm = result.myLine.pm = bx.mine.pm; result.myLine.min = L.min; result.myLine.tov = L.tov; }
      result.box = bx.entry ? st.gameLog.length - 1 : null;
    } catch (e) { if (typeof console !== 'undefined') console.warn('box score', e); }

    if (!s.sat) {
      p.energy = clamp(p.energy - 25 + 15, 0, 100);
      var sl = st.seasonLine, e = curEntry(st);
      sl.gp++; ['pts', 'reb', 'ast', 'stl', 'blk', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta'].forEach(function (k) { sl[k] = (sl[k] || 0) + L[k]; });
      e.gp++; ['pts', 'reb', 'ast', 'stl', 'blk'].forEach(function (k) { e[k] += L[k]; });
      lv = gainXP(st, xp);
      result.levelUp = lv;
    }
    p.fame = clamp(p.fame + fame, 0, 100);
    if (!s.sat) {
      try { result.mind = pressureResult(st, s, { grade: grade, win: win, first: firstGame, week: g && g.week, op: op, fame: big }); } catch (e3) { if (typeof console !== 'undefined') console.warn('pressure', e3); }
    }
    // v35: the game's pay goes on the books (salary for a regular-season game, bonuses, merch), paid out at season end
    var MnG = MoneyMod();
    if (MnG) { try { result.pay = MnG.onGame(st, { po: !!s.playoff, sat: !!s.sat, win: win, grade: grade, mvp: mvp, fans: p.fans || 0 }); if (result.mind && result.pay) result.mind.merch = result.pay.merch; } catch (e9) { if (typeof console !== 'undefined') console.warn('money', e9); } }

    // v24: the coach (and from further away, the GM) saw that
    if (FOa && st.fo) {
      try {
        var idn = teamIdentity(st, me.id), myR = idn && (idn.roles || []).filter(function (x) { return x.isMe; })[0], pr = s.press || {};
        FOa.afterMyGame(st, { grade: grade, win: win, line: L, pm: L.pm, sat: s.sat, playoff: !!s.playoff, roleKey: myR ? myR.role : null,
          gwMake: !!pr.gwMake, gwMiss: !!pr.gwMiss, cMake: !!pr.cMake });
      } catch (e5) { if (typeof console !== 'undefined') console.warn('front office', e5); }
    }
    // news
    var nm = p.name, M = me.name, O = op.name, sc = Math.max(us, them) + '-' + Math.min(us, them), pre = s.playoff ? s.label.toUpperCase() + ': ' : '';
    if (s.sat) addNews(st, pre + 'Without ' + nm + ', the ' + M + (win ? ' still beat the ' + O + ' ' : ' fall to the ' + O + ' ') + sc);
    else if (L.pts >= 30) addNews(st, pre + nm + ' erupts for ' + L.pts + (win ? ' as the ' + M + ' beat the ' + O + ' ' : ' but the ' + M + ' fall to the ' + O + ' ') + sc);
    else if (win) addNews(st, pre + pick(st, ['The ' + M + ' top the ' + O + ' ' + sc + '; ' + nm + ' scores ' + L.pts,
      nm + ' (' + L.pts + ' pts, ' + L.ast + ' ast) powers the ' + M + ' past the ' + O + ' ' + sc,
      M + ' win ' + sc + ' over the ' + O + (mvp ? '. ' + nm + ' named Player of the Game' : '')]));
    else addNews(st, pre + pick(st, ['The ' + O + ' hand the ' + M + ' a ' + sc + ' loss', oppStar.name + ' drops ' + oppTop + ' as the ' + O + ' beat the ' + M + ' ' + sc,
      'Tough night: ' + M + ' fall ' + sc + ' to the ' + O + (L.pts ? '; ' + nm + ' had ' + L.pts : '')]));

    var e2 = curEntry(st), wkKey = st.season + ':' + st.phase + ':' + g.week, wasPo = st.phase === 'playoffs', poRound = wasPo && st.playoff ? st.playoff.round : 0;
    st._cap = [];   // v21: the night's other results, kept for the studio show
    if (st.phase === 'regular') {
      var idx = g.week - 1, gm = st.schedule[idx];
      gm.played = true; gm.result = { us: us, them: them, win: win, myPts: s.sat ? 0 : L.pts, sat: s.sat };
      if (win) { me.w++; op.l++; e2.w++; } else { me.l++; op.w++; e2.l++; }
      simWeek(st, [me.id, op.id], wkKey);
      if (FOa && st.fo) { try { FOa.afterWeek(st, g.week); } catch (e6) { if (typeof console !== 'undefined') console.warn('trade deadline', e6); } }
      deskUpdate(st);
    } else if (st.phase === 'playoffs') {
      var ser = playoffResult(st, win, us, them);
    }
    var night = { key: wkKey, week: g.week, po: wasPo ? 1 : 0, round: poRound, label: s.label, games: st._cap || [], ser: ser || null,
      my: { a: me.id, b: op.id, home: s.home ? 1 : 0, sa: us, sb: them, ot: s._ot || 0, sat: s.sat ? 1 : 0, live: s.live ? 1 : 0, grade: grade, mvp: mvp ? 1 : 0,
        line: s.sat ? null : copy(L), rep: s.sat ? null : s.rep || null, top: (st._capMine || {}).top || null, tm: (st._capMine || {}).tm || null } };
    delete st._cap; delete st._capMine; st.slate = null;
    try { var DM = DynMod(); if (DM && DM.afterGame) DM.afterGame(st, night, Sim); } catch (e4) { if (typeof console !== 'undefined') console.warn('dynamite', e4); }
    // v31: endorsements (endorse.js): deals pay like a salary, offers on the table wait or move, and after the game a company may knock
    try { var EN = EnMod(); if (EN && EN.afterGame) EN.afterGame(st, night, result); } catch (e8) { if (typeof console !== 'undefined') console.warn('endorse', e8); }
    // v29: Tweeter writes the night's posts (your game, the slate, the analysts, the memes, the rumors settling)
    try { var prs = s.press || {}; night.my.gw = prs.gwMake ? 1 : prs.gwMiss ? -1 : 0; var TW = TwMod(); if (TW && TW.afterGame) TW.afterGame(st, night, Sim); } catch (e7) { if (typeof console !== 'undefined') console.warn('tweeter', e7); }
    // v46: the calendar (days.js): the day after a game is an off day
    try { var DY = DaysMod(); if (DY && DY.afterGame) DY.afterGame(st, night, result); } catch (e10) { if (typeof console !== 'undefined') console.warn('days', e10); }
    // v32: THE FALLOUT is written now, watched or not, so the desk's memory moves on the same either way
    try { if (DM && DM.wrap) DM.wrap(st); } catch (e9) { if (typeof console !== 'undefined') console.warn('dynamite', e9); }
    save(st);
    return result;
  }

  function seasonReady(st) {
    return !!(st && st.phase === 'regular' && st.schedule && st.schedule.length && st.schedule.every(function (g) { return g.played; }));
  }
  // One row per player, including the games before a trade. Never use generated career
  // history, playoff games, the commissioner's ghost, or the player's overall rating.
  function awardRows(st, games, ladderOnly) {
    var rows = [], min = Math.ceil(games * 0.55);
    var impact = statImpact;
    function collect(p, t) {
      var me = p === st.player, now = zline(), prev = zline();
      function count(x) {
        if (!x || !x.r || x.g) return;
        if (x.s === st.season) addLine(now, x.r);
        if (x.s === st.season - 1) addLine(prev, x.r);
      }
      (p.cx || []).forEach(count);
      count(p.sx);
      if (!now[0]) return;
      var a = avgOf(now), pct = t.w / Math.max(1, t.w + t.l), id = me ? 'me' : p.id;
      var row = { id: id, player: p, team: t, a: a, rookie: me ? st.season === 1 : p.exp === 0 && !prev[0],
        imp: impact(a), pct: pct, defense: 2.8 * a.blk + 3 * a.stl + 0.45 * a.dreb + pct * 2 };
      if (ladderOnly) { rows.push(row); return; }
      if (prev[0] >= 8) {
        row.from = avgOf(prev); row.to = a;
      } else if (a.g >= min) {
        // Launch seasons have no played baseline. Compare the last five appearances
        // to the earlier games, using the same window for the user and the league.
        var recent = me ? (st.gameLog || []).filter(function (g) { return g.s === st.season && !g.po && g.line && g.line[0]; }).slice(-5).map(function (g) { return g.line; }) :
          (p.gl || []).filter(function (g) { return g[0] === st.season && !g[1]; }).slice(0, 5).map(function (g) { return g.slice(7); });
        if (recent.length === 5 && a.g > 5) {
          var last = recent.reduce(addLine, zline());
          row.from = avgOf(now.map(function (v, i) { return v - last[i]; }));
          row.to = avgOf(last); row.split = true;
        }
      }
      if (row.from) row.gain = impact(row.to) - impact(row.from);
      rows.push(row);
    }
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { collect(p, t); }); });
    if (!st.commish) collect(st.player, myTeam(st));
    var eligible = rows.filter(function (x) { return x.a.g >= min; }), pool = eligible.length >= 15 ? eligible : rows;
    // v92: the two votes. `score` is the All-League vote (the rookie award reads it too), `mvp` is the MVP vote.
    var best = pool.reduce(function (m, x) { return Math.max(m, x.imp); }, 1);
    var recs = st.league.teams.map(function (t) { return t.w / Math.max(1, t.w + t.l); });
    var low = Math.min.apply(null, recs), span = Math.max.apply(null, recs) - low;
    rows.forEach(function (x) {
      x.wins = span > 0 ? clamp((x.pct - low) / span, 0, 1) : 0.5;
      x.score = (1 - AWARD_VOTE.alg) * x.imp + AWARD_VOTE.alg * x.wins * best;
    });
    var more = mvpExtras(st, rows, pool);
    rows.forEach(function (x) { x.mvp = mvpScore(x.imp, x.wins, more[x.id], best); });
    var race = rankAward(pool, 'mvp');
    if (AWARD_VOTE.seeds) {
      var clinched = {};
      CONFS.forEach(function (c) { confStandings(st, c).slice(0, AWARD_VOTE.seeds).forEach(function (r) { clinched[r.team.id] = 1; }); });
      var field = race.filter(function (x) { return clinched[x.team.id]; });
      if (field.length) race = field;
    }
    // The MVP leads the All-League first team. The other fourteen places go by the All-League vote.
    var leaders = race.slice(0, 1).concat(rankAward(pool, 'score').filter(function (x) { return x !== race[0]; }));
    return { rows: rows, min: min, leaders: leaders, race: race, more: more, best: best, low: low, span: span };
  }
  // v92: team wins are part of the vote. A share of a player's score is his team's record (the best record in the league
  // is the whole share, the worst is none of it) and the rest is his own box score, measured against the best box score on
  // the ballot: 30% of the MVP vote and 10% of the All-League vote. And the MVP plays for a team that is in the playoffs
  // when the votes are counted: one of the top `seeds` of its conference, the places the play-in can't take away.
  // v157 (Shine: "add plus minus, defence beyond stats"): `pm` and `def` are two more parts of the MVP vote (mvpExtras), and
  // the box score is what is left: 50% box score, 30% team wins, 10% plus-minus, 10% defense.
  var AWARD_VOTE = { mvp: 0.3, pm: 0.1, def: 0.1, alg: 0.1, seeds: 6 };
  function mvpScore(imp, wins, more, best) {
    var V = AWARD_VOTE; return (1 - V.mvp - V.pm - V.def) * imp + (V.mvp * wins + V.pm * more.pm + V.def * more.def) * best;
  }
  // how hard a man is to score on, steals and blocks left out (the box score has those): his better one of perimeter and
  // interior defense, which is the job he gets, and some of the other one, for when he is switched off it
  function guarding(a) { var p = +a.perD || 0, i = +a.intD || 0; return Math.max(p, i) * 0.7 + Math.min(p, i) * 0.3; }
  // Plus-minus and defense for the MVP vote, by id, each -1 to 1: 1 is the best on the ballot, 0 is a man who changes nothing
  // (an even plus-minus, the league's average defender), and below 0 costs him. Defense counts for the minutes he plays it.
  function mvpExtras(st, rows, pool) {
    var min = 0, sum = 0, topP = 0, topD = 0, out = {};
    pool.forEach(function (x) { min += x.a.min || 0; sum += guarding(x.player.attrs) * (x.a.min || 0); });
    var avg = min ? sum / min : 0;
    function pm(x) {   // a season that began before there was plus-minus has it from the notes the Intangibles are read from
      var c = x.player.im; return x.a.pm != null ? x.a.pm : c && c[0] === st.season && c[1] > 0 ? c[5] / c[1] : 0;
    }
    rows.forEach(function (x) { out[x.id] = { pm: pm(x), def: (guarding(x.player.attrs) - avg) * (x.a.min || 0) / 36 }; });
    pool.forEach(function (x) { topP = Math.max(topP, out[x.id].pm); topD = Math.max(topD, out[x.id].def); });
    rows.forEach(function (x) { var o = out[x.id]; o.pm = topP > 0 ? clamp(o.pm / topP, -1, 1) : 0; o.def = topD > 0 ? clamp(o.def / topD, -1, 1) : 0; });
    return out;
  }
  function statImpact(a) { return ImpactMod().impact(a); }
  function rankAward(list, key) {
    return list.slice().sort(function (a, b) { return b[key] - a[key] || b.a.g - a.a.g || (a.id < b.id ? -1 : 1); });
  }
  // Read-only preview with a prorated games minimum and the same tiebreakers as the ballot.
  function mvpLadder(st) {
    return awardRows(st, asPlayed(st), true).race.slice(0, 5).map(function (r) {
      var t = r.team;
      return { id: r.id, name: r.player.name, tid: t.id, abbr: t.abbr, color: t.primary,
        w: t.w, l: t.l, a: r.a, score: r.mvp };
    });
  }
  // v143 (Shine: "just make it highest to lowest mvp ratings, like an actual best players list"): everybody's MVP rating, the
  // number the MVP vote goes by (v157: box score, team wins, plus-minus and defense), best first. Two things the vote leaves to its rules are in
  // the number here, so that one list can hold everybody: a man short of the games minimum gets his share of it, and in the first EARLY
  // nights his last season fills in (his ratings, if he has none). After that it is the vote's own number.
  // The trophy also wants a top six team (AWARD_VOTE.seeds); a list of the best players doesn't.
  var EARLY = 15;
  function mvpBoard(st) {
    var n = asPlayed(st), R = awardRows(st, n, true), k = clamp(n / EARLY, 0, 1), by = {}, all = [], F = null;
    R.rows.forEach(function (x) { by[x.id] = x; });
    function before(p) {
      var r = zline(), me = p === st.player; (p.cx || []).concat(p.sx || []).forEach(function (x) { if (x && x.r && !x.g && x.s === st.season - 1) addLine(r, x.r); });
      if (r[0] >= 20) return statImpact(avgOf(r));
      F = F || impactFit(st); var x = ((me ? mySkill(st) : skill(p)) - 75) / 10; return Math.max(3, F.ng[0] + F.ng[1] * x + F.ng[2] * x * x);
    }
    function add(p, t) { var id = p === st.player ? 'me' : p.id, r = by[id]; all.push({ id: id, p: p, t: t, r: r, was: k < 1 ? before(p) : 0, in: r ? Math.min(1, r.a.g / Math.max(1, R.min)) : 0 }); }
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { add(p, t); }); });
    if (!st.commish) add(st.player, myTeam(st));
    var top = all.reduce(function (m, x) { return Math.max(m, x.was); }, 0), best = k * R.best + (1 - k) * top;
    return all.map(function (x) {
      var pct = x.t.w / Math.max(1, x.t.w + x.t.l), wins = 0.5 + ((R.span > 0 ? clamp((pct - R.low) / R.span, 0, 1) : 0.5) - 0.5) * k;
      var m = x.r ? R.more[x.id] : { pm: 0, def: 0 }, on = k * x.in, full = on + 1 - k;
      var v = mvpScore(on * (x.r ? x.r.imp : 0) + (1 - k) * x.was, wins * full, { pm: m.pm * on, def: m.def * on }, best);
      return { id: x.id, v: Math.max(0, v), a: x.r ? x.r.a : null, w: x.t.w, l: x.t.l };
    }).sort(function (a, b) { return b.v - a.v; });
  }
  function awardBallot(st) {
    histDo('open', st);
    var ballot = awardRows(st, st.schedule.length, false), rows = ballot.rows, leaders = ballot.leaders, min = ballot.min;
    var rookies = rows.filter(function (x) { return x.rookie; });
    var regulars = rookies.filter(function (x) { return x.a.g >= min; });
    var improved = leaders.filter(function (x) { return x.from && !x.split; });
    if (!improved.length) improved = leaders.filter(function (x) { return x.from; });
    // v159: Sixth Man of the Year: a regular who came off the bench in more than half of his games, by his box score alone
    var bench = function (x) { return x.a.gs != null && x.a.gs * 2 < x.a.g; };
    var sixth = rankAward(leaders.filter(bench), 'imp').slice(0, 1);
    var picks = [rankAward(regulars.length ? regulars : rookies, 'score').slice(0, 1),
      rankAward(leaders, 'defense').slice(0, 1), rankAward(improved, 'gain').slice(0, 1),
      leaders.slice(0, 5), leaders.slice(5, 10), leaders.slice(10, 15), leaders.slice(0, 1), sixth];
    var photos = {}, ids = picks.map(function (group) { return group.map(snapshot); });
    function snapshot(x) {
      var p = x.player, a = x.a;
      photos[x.id] = { name: p.name, pos: p.pos || p.position, number: p.number, tid: x.team.id, look: copy(p.look),
        pts: a.pts, ast: a.ast, reb: a.reb, stl: a.stl, blk: a.blk, dreb: a.dreb, g: a.g };
      return x.id;
    }
    // v159: Coach of the Year (history.js). He is on the roll as 'c:' and his team's id
    var coy = (histDo('coachVote', st) || [])[0]; ids.push([]);
    if (coy) {
      ids[8].push('c:' + coy.t.id);
      photos['c:' + coy.t.id] = { name: coy.t.coach.name, coach: 1, tid: coy.t.id, look: copy(coy.t.coach.look), w: coy.t.w, l: coy.t.l, over: Math.round(coy.over * (coy.t.w + coy.t.l)), was: coy.was == null ? null : Math.round(coy.was * 1000) / 1000 };
    }
    // Feature one standout per clinched team. Play-in teams haven't qualified yet.
    var stars = [];
    CONFS.forEach(function (c) {
      var seeds = confStandings(st, c).slice(0, 6).map(function (r) { return r.team.id; });
      var best = seeds.map(function (id) {
        return leaders.find(function (r) { return r.team.id === id; }) || rankAward(rows.filter(function (r) { return r.team.id === id; }), 'score')[0];
      }).filter(Boolean);
      stars = stars.concat(rankAward(best, 'score').slice(0, 2).map(snapshot));
    });
    var mip = picks[2][0];
    if (mip) photos[mip.id].change = { before: mip.from.pts, after: mip.to.pts, gain: Math.round(mip.gain * 10) / 10, split: !!mip.split };
    var scoring = leaders.slice().sort(function (a, b) { return b.a.pts - a.a.pts; })[0];
    var mine = [];
    ['Rookie of the Year', 'Defensive Player of the Year', 'Most Improved Player', 'All-League', 'All-League', 'All-League', 'MVP', 'Sixth Man of the Year'].forEach(function (label, i) {
      if (ids[i].indexOf('me') >= 0) mine.push(label);
    });
    if (scoring && scoring.id === 'me') mine.push('Scoring title');
    var e = curEntry(st);
    e.honors = ids.map(function (group) { return group.map(function (id) { return [id, photos[id].name, photos[id].tid]; }); });
    histDo('awards', st, ids);
    st.broadcast = { season: st.season, step: 0, ids: ids, photos: photos, stars: stars };
    return { mine: mine, leaders: leaders };
  }

  function endRegularSeason(st, present) {
    if (!seasonReady(st) || curEntry(st).honors) return false;
    var p = st.player, e = curEntry(st), sl = st.seasonLine, me = myTeam(st);
    var ballot = awardBallot(st), awards = ballot.mine, top = ballot.leaders[0];
    var mine = { ppg: sl.pts / Math.max(1, sl.gp) };
    // Keep the actual All-Star weekend selections, with a performance fallback for old saves.
    var asPool = ballot.leaders.map(function (x) { return { me: x.id === 'me', p: x.player, t: x.team }; });
    var asMid = asMidSel(st, asPool), asSel = asMid || asPool.slice(0, ALL_STARS);   // v65: the All-Star weekend's picks
    asSel.forEach(function (x) { if (x.me) awards.push('All-Star'); else { x.p.as = (x.p.as || 0) + 1; heart(st, x.p, HEART.as); } });
    // v75: the season's honours feed the love of the game (yours are counted with your awards below)
    ballot.leaders.slice(0, 15).forEach(function (r, i) { if (r.id !== 'me') heart(st, r.player, HEART.alg + (i ? 0 : HEART.mvp)); });
    st.league.allStars = { season: st.season, ids: asSel.map(function (x) { return x.me ? 'me' : x.p.id; }) };
    if (!asMid) addNews(st, 'ALL-STARS named for season ' + st.season + ': ' + asSel.filter(function (x) { return !x.me; }).slice(0, 3).map(function (x) {
      return x.p.name + (x.p.nickname ? " '" + x.p.nickname + "'" : ''); }).join(', ') + ' and more');
    var bonus = { 'Defensive Player of the Year': [6, 0], 'Most Improved Player': [4, 0], 'Sixth Man of the Year': [4, 0], MVP: [10, 250], 'Rookie of the Year': [6, 120], 'All-League': [4, 100], 'Scoring title': [4, 100], 'All-Star': [3, 60] };
    var MnA = MoneyMod();
    var lift = { 'All-Star': HEART.as, 'All-League': HEART.alg, MVP: HEART.mvp };
    awards.forEach(function (a) { p.fame = clamp(p.fame + bonus[a][0], 0, 100); if (MnA) MnA.award(st, a); if (!st.commish) heart(st, p, lift[a] || 0);
      if (a === 'All-Star') { var asN = myHonors(st).asAll + 1; addNews(st, 'ALL-STAR: ' + p.name + ' is named an All-Star' + (asN > 1 ? ' for the ' + ordinal(asN) + ' time' : ' for the first time') + '!'); }
      else addNews(st, 'AWARD: ' + p.name + ' wins ' + a + '! (' + mine.ppg.toFixed(1) + ' ppg)'); });
    checkMyNickname(st);
    var hall = HallMod();
    if (hall) hall.seasonAwards(st, ballot.leaders, awards);
    var six = st.broadcast.ids[7][0], coy = st.broadcast.ids[8][0], ph = st.broadcast.photos;   // v159
    if (coy) addNews(st, 'COACH OF THE YEAR: ' + ph[coy].name + ' of the ' + team(st, ph[coy].tid).name + ' (' + ph[coy].w + '-' + ph[coy].l + ')');
    if (six && six !== 'me') addNews(st, 'SIXTH MAN OF THE YEAR: ' + ph[six].name + ' of the ' + team(st, ph[six].tid).name + ' (' + ph[six].pts.toFixed(1) + ' ppg off the bench)');
    if (top && top.id !== 'me') addNews(st, top.player.name + ' of the ' + top.team.name + ' takes home MVP (' + top.a.pts.toFixed(1) + ' ppg)');
    e.awards = awards; st.awards = awards;

    // v64: the conference seeds decide it. 1-6 are in, 7-10 play the play-in, 11-15 go home.
    startPlayoffs(st);
    st.phase = 'playoffs';
    deskUpdate(st);
    if (st.commish) st.playoff.alive = false;
    if (present) { save(st); return true; }
    return releasePlayoffs(st);
  }
  function releasePlayoffs(st) {
    var show = st.broadcast;
    if (!show || show.season !== st.season || show.done || st.phase !== 'playoffs') return false;
    show.done = true;
    var p = st.player, me = myTeam(st);
    if (st.commish) { addNews(st, 'PLAYOFFS: The regular season is over. The play-in tips off next'); return true; }
    var pf = st.playoff, mySeed = pf.seed, tag = me.w + '-' + me.l;
    if (pf.alive) {
      poCatchUp(st);
      var days = DaysMod();
      if (days && st.days && !st.days.off) { st.days.day++; days.startOff(st); }
      p.energy = Math.min(100, p.energy + 40);
      if (mySeed <= 6) addNews(st, 'PLAYOFFS! The ' + me.name + ' clinch the #' + mySeed + ' seed in the ' + pf.conf + ' (' + tag + '). A few days off first: energy +40');
      else addNews(st, 'PLAY-IN! The ' + me.name + ' finish ' + ordinal(mySeed) + ' in the ' + pf.conf + ' (' + tag + ') and head to the play-in tournament' +
        (mySeed <= 8 ? ': win once and they are the ' + mySeed + ' seed' : ': two wins to get in') + '. Energy +40');
    } else {
      addNews(st, 'The ' + me.name + ' miss the playoffs at ' + tag + ' (' + ordinal(mySeed) + ' in the ' + pf.conf + '). Wait till next year.');
      simRestOfPlayoffs(st);
      finalizeSeason(st, 'Missed playoffs');
    }
    return true;
  }

  // ------------------------------------------------------------------ v64 Playoffs (NBA format)
  // Shine: "8 from each conference, best of 7, with a play-in tournament first". General rules, every season:
  // - Seeds 1-10 per conference by record (win %, wins, team rating, id). Seeds 1-6 are in.
  // - Play-in, one game each: 7 hosts 8 (the winner is the 7 seed); 9 hosts 10 (the loser is out); then the 7-8 loser
  //   hosts the 9-10 winner for the 8 seed.
  // - Then best-of-7 series, 2-2-1-1-1 (the better seed hosts games 1, 2, 5 and 7): 1v8, 4v5, 3v6, 2v7, the winners
  //   meet in bracket order (conference semifinals, conference finals). The Finals: the two conference champions, home
  //   court to the better regular-season record.
  // - One night = one game of every matchup still going in the round. Yours is played by you; the rest are simmed.
  //   When your series is over, the round's other series finish, and the next round starts.
  var PO_ROUNDS = ['Play-In', 'First Round', 'Conference Semifinals', 'Conference Finals', 'Finals'];
  var PO_SHORT = ['play-in', 'first round', 'second round', 'conference finals', 'Finals'];
  var PO_HOME = [1, 1, 0, 0, 1, 0, 1];   // game n (from 0) is hosted by the better seed (a)
  function confOf(id) { return CONF_OF[id && id.id ? id.id : id] || 'East'; }
  function confStandings(st, c) { return standings(st).filter(function (r) { return confOf(r.team.id) === c; }); }
  function betterRecord(st, x, y) {   // the side with home court in the Finals
    var T = standings(st), ix = -1, iy = -1;
    T.forEach(function (r, i) { if (r.team.id === x) ix = i; if (r.team.id === y) iy = i; });
    return ix <= iy ? x : y;
  }
  function poMatch(a, b, seedA, seedB, conf, need, slot) {
    return { a: a, b: b, seedA: seedA, seedB: seedB, conf: conf, need: need, wa: 0, wb: 0, g: [], winner: null, loser: null, score: null, pi: slot || null };
  }
  function poHomeA(m) { return m.need === 1 ? true : PO_HOME[Math.min(6, m.wa + m.wb)] === 1; }
  function poList(pf) {   // the matchups of the current stage
    var b = pf && pf.bracket; if (!b) return [];
    if (pf.round === 0) {
      var L = [];
      CONFS.forEach(function (c) { var x = pf.pi && pf.pi[c]; if (!x) return; if (pf.pis === 2) { if (x.s8) L.push(x.s8); } else L.push(x.s78, x.s910); });
      return L;
    }
    if (pf.round >= 1 && pf.round <= 3) return b['r' + pf.round] || [];
    if (pf.round === 4) return b.final ? [b.final] : [];
    return [];
  }
  function poTonight(st) {   // every other matchup that plays tonight
    var me = st.player.teamId;
    return poList(st.playoff).filter(function (m) { return m && !m.winner && m.a !== me && m.b !== me; });
  }
  function poLabel(pf, m) {
    if (pf.round === 0) return m.pi === '78' ? 'Play-In · 7 vs 8' : m.pi === '910' ? 'Play-In · 9 vs 10' : 'Play-In · For the 8 Seed';
    return PO_ROUNDS[pf.round] + ' · Game ' + (m.wa + m.wb + 1);
  }
  function poSeriesView(st, m) {
    var me = st.player.teamId, meA = m.a === me;
    return { round: st.playoff.round, name: PO_ROUNDS[st.playoff.round] || 'Playoffs', game: m.wa + m.wb + 1, need: m.need,
      us: meA ? m.wa : m.wb, them: meA ? m.wb : m.wa, seed: meA ? m.seedA : m.seedB, oppSeed: meA ? m.seedB : m.seedA, pi: m.pi };
  }
  // "Comets lead 3-1", "Series tied 2-2", "Comets win 4-2"
  function poStatus(st, m) {
    if (!m || m.need === 1) return m && m.winner ? team(st, m.winner).name + ' win' : '';
    var A = team(st, m.a), B = team(st, m.b), hi = Math.max(m.wa, m.wb), lo = Math.min(m.wa, m.wb);
    if (m.wa === m.wb) return 'Series tied ' + m.wa + '-' + m.wb;
    var lead = m.wa > m.wb ? A : B;
    return lead.name + (m.winner ? ' win ' : ' lead ') + hi + '-' + lo;
  }
  function poAddGame(m, sa, sb, aHome) {
    m.g.push([sa, sb, aHome ? 1 : 0]); m.score = [sa, sb];
    if (sa > sb) m.wa++; else m.wb++;
    if (m.wa >= m.need) { m.winner = m.a; m.loser = m.b; } else if (m.wb >= m.need) { m.winner = m.b; m.loser = m.a; }
  }
  function poSimGame(st, m) {   // one game of an AI matchup, with box scores
    var aH = poHomeA(m), A = team(st, m.a), B = team(st, m.b), r = simGame(st, A, B, aH, true);
    recordAIGame(st, A, B, r, aH, true);
    poAddGame(m, r.a, r.b, aH);
  }
  function poFinishStage(st) {   // games on later nights: kept out of tonight's studio-show capture
    var cap = st._cap; delete st._cap;
    poList(st.playoff).forEach(function (m) { var k = 0; while (!m.winner && k++ < 9) poSimGame(st, m); });
    if (cap) st._cap = cap;
  }
  // play on without you until you have a game again (a top-6 seed waits out the play-in, a 7-8 winner the 8-seed game)
  function poCatchUp(st) {
    var pf = st.playoff, k = 0;
    while (pf.alive && !myPlayoffMatch(st) && pf.round < 5 && k++ < 12) { poFinishStage(st); poAdvance(st); }
  }
  function startPlayoffs(st) {
    var me = st.player.teamId, myConf = confOf(me), pf = { fmt: 2, round: 0, pis: 1, alive: false, seed: null, conf: myConf, made: false,
      seeds: [], cseeds: {}, pi: {}, n: 0, bracket: { r1: null, r2: null, r3: null, final: null, champion: null } };
    CONFS.forEach(function (c) {
      var ids = confStandings(st, c).map(function (r) { return r.team.id; });
      pf.cseeds[c] = ids.slice(0, 10);
      pf.pi[c] = { s78: poMatch(ids[6], ids[7], 7, 8, c, 1, '78'), s910: poMatch(ids[8], ids[9], 9, 10, c, 1, '910'), s8: null };
      if (c === myConf) { var k = ids.indexOf(me); pf.seed = k + 1; pf.alive = k >= 0 && k < 10; pf.made = k >= 0 && k < 6; }
    });
    st.playoff = pf;
  }
  // move on when every matchup of the stage is decided (play-in night 1 -> night 2 -> first round -> ... -> champion)
  function poAdvance(st) {
    var pf = st.playoff, b = pf.bracket, list = poList(pf), me = st.player.teamId;
    if (pf.round >= 5 || list.some(function (m) { return !m.winner; })) return false;
    if (pf.round >= 1) list.forEach(function (m) { story('series', st, m, pf.round); });   // v164
    var winSeed = function (m) { return m.winner === m.a ? m.seedA : m.seedB; };
    var pair = function (x, y) {
      var sx = winSeed(x), sy = winSeed(y);
      return sx <= sy ? poMatch(x.winner, y.winner, sx, sy, x.conf, 4) : poMatch(y.winner, x.winner, sy, sx, x.conf, 4);
    };
    if (pf.round === 0 && pf.pis === 1) {
      CONFS.forEach(function (c) { var x = pf.pi[c]; x.s8 = poMatch(x.s78.loser, x.s910.winner, x.s78.loser === x.s78.a ? 7 : 8, x.s910.winner === x.s910.a ? 9 : 10, c, 1, '8'); });
      pf.pis = 2;
    } else if (pf.round === 0) {
      b.r1 = [];
      CONFS.forEach(function (c) {
        var ids = pf.cseeds[c].slice(0, 6), x = pf.pi[c];
        ids.push(x.s78.winner, x.s8.winner);
        if (x.s78.winner === me) pf.seed = 7;
        if (x.s8.winner === me) pf.seed = 8;
        if (ids.indexOf(me) >= 0) pf.made = true;
        pf.cseeds[c] = ids.concat(pf.cseeds[c].filter(function (id) { return ids.indexOf(id) < 0; }));   // final seeds: 1-8, then the play-in losers
        var sd = function (n) { return ids[n - 1]; };
        b.r1.push(poMatch(sd(1), sd(8), 1, 8, c, 4), poMatch(sd(4), sd(5), 4, 5, c, 4), poMatch(sd(3), sd(6), 3, 6, c, 4), poMatch(sd(2), sd(7), 2, 7, c, 4));
      });
      pf.seeds = b.r1.reduce(function (o, m) { o.push(m.a, m.b); return o; }, []);
      pf.round = 1;
    } else if (pf.round === 1 || pf.round === 2) {
      var cur = b['r' + pf.round], nx = [];
      for (var i = 0; i + 1 < cur.length; i += 2) nx.push(pair(cur[i], cur[i + 1]));
      b['r' + (pf.round + 1)] = nx;
      pf.round++;
    } else if (pf.round === 3) {
      var e = b.r3[0], w = b.r3[1], hi = betterRecord(st, e.winner, w.winner), lo = hi === e.winner ? w.winner : e.winner;
      var seedOf = function (id) { var m = id === e.winner ? e : w; return winSeed(m); };
      b.final = poMatch(hi, lo, seedOf(hi), seedOf(lo), 'Finals', 4);
      pf.round = 4;
    } else if (pf.round === 4) {
      b.champion = b.final.winner; pf.round = 5;
    }
    return true;
  }
  function simRestOfPlayoffs(st) {
    var pf = st.playoff, k = 0;
    while (pf.round < 5 && k++ < 20) { poFinishStage(st); poAdvance(st); }
    var b = pf.bracket;
    if (b.champion && b.champion !== st.player.teamId) {
      var c = team(st, b.champion), f = b.final, o = team(st, f.winner === f.a ? f.b : f.a);
      addNews(st, 'The ' + teamName(c) + ' are league champions! They beat the ' + o.name + ' ' + Math.max(f.wa, f.wb) + '-' + Math.min(f.wa, f.wb) + ' in the Finals');
    }
  }
  // after every one of your playoff games: your matchup, tonight's other games, then whatever the result opens up.
  // Returns what the night meant for you (the studio show and Tweeter read it as night.ser).
  function playoffResult(st, win, us, them) {
    var pf = st.playoff, b = pf.bracket, me = st.player.teamId, t = myTeam(st);
    var m = myPlayoffMatch(st);
    if (!m) return null;
    var meA = m.a === me, aH = poHomeA(m), round = pf.round, opp = team(st, meA ? m.b : m.a);
    poTonight(st).forEach(function (x) { poSimGame(st, x); });
    poAddGame(m, meA ? us : them, meA ? them : us, aH);
    pf.n = (pf.n || 0) + 1;
    var ser = { round: round, pi: m.pi, need: m.need, us: meA ? m.wa : m.wb, them: meA ? m.wb : m.wa, over: m.winner ? 1 : 0, out: 0, adv: 0, champ: 0, status: m.need > 1 ? poStatus(st, m) : '' };
    if (!m.winner) {
      var hiW = Math.max(ser.us, ser.them) + '-' + Math.min(ser.us, ser.them);
      addNews(st, PO_ROUNDS[round].toUpperCase() + ': ' + (ser.us === ser.them ? 'The ' + t.name + ' and the ' + opp.name + ' are tied ' + hiW
        : 'The ' + t.name + (ser.us > ser.them ? ' lead' : ' trail') + ' the series ' + hiW + ' against the ' + opp.name) +
        (Math.max(ser.us, ser.them) === 3 && ser.us !== ser.them ? (ser.us === 3 ? '. One win from moving on' : '. Facing elimination') : ''));
      return ser;
    }
    var won = m.winner === me;
    // the play-in's 7-8 loser gets a second chance; every other loss ends the season
    if (!won && m.pi !== '78') {
      pf.alive = false; ser.out = 1;
      pf.round = Math.max(pf.round, round);
      simRestOfPlayoffs(st);
      var res = ['Lost in the play-in', 'Lost first round', 'Lost conference semifinals', 'Lost conference finals', 'Lost Finals'][round];
      if (round === 4) addNews(st, 'The ' + teamName(team(st, b.champion)) + ' beat the ' + t.name + ' ' + Math.max(m.wa, m.wb) + '-' + Math.min(m.wa, m.wb) + ' in the Finals.');
      else if (round === 0) addNews(st, 'The ' + t.name + ' are knocked out in the play-in by the ' + opp.name + '.');
      else addNews(st, 'ELIMINATED: The ' + opp.name + ' knock the ' + t.name + ' out of the ' + PO_ROUNDS[round] + ', ' + Math.max(m.wa, m.wb) + '-' + Math.min(m.wa, m.wb) + '.');
      finalizeSeason(st, res);
      return ser;
    }
    if (won && round === 4) {
      b.champion = me; pf.round = 5; pf.alive = false; ser.champ = 1; ser.adv = 1;
      var p = st.player; p.fame = clamp(p.fame + 8, 0, 100); var MnC = MoneyMod(); if (MnC) MnC.award(st, 'Champions');
      addNews(st, 'CHAMPIONS! ' + p.name + ' and the ' + teamName(t) + ' win the title, ' + Math.max(m.wa, m.wb) + '-' + Math.min(m.wa, m.wb) + ' over the ' + opp.name + '!');
      finalizeSeason(st, 'Champions');
      return ser;
    }
    ser.adv = won ? 1 : 0;
    // finish the stage, and keep going until you have a game again (a 7-8 winner waits out the 8-seed game)
    poFinishStage(st); poAdvance(st); poCatchUp(st);
    var nm = myPlayoffMatch(st), nOpp = nm ? team(st, nm.a === me ? nm.b : nm.a) : null;
    if (!nm) return ser;   // should not happen: a live team always has a next matchup
    if (round === 0 && won) addNews(st, 'IN! The ' + t.name + ' win the play-in and take the #' + pf.seed + ' seed. Up next: the ' + nOpp.name + ' in the First Round');
    else if (round === 0) addNews(st, 'One more chance: the ' + t.name + ' lose to the ' + opp.name + ' but host the ' + nOpp.name + ' for the 8 seed');
    else if (pf.round === 4) addNews(st, 'The ' + t.name + ' win the ' + pf.conf + ' and are going to the FINALS! They will face the ' + nOpp.name);
    else addNews(st, 'SERIES WON: The ' + t.name + ' beat the ' + opp.name + ' ' + Math.max(m.wa, m.wb) + '-' + Math.min(m.wa, m.wb) + ' and move on to the ' + PO_ROUNDS[pf.round] + ' against the ' + nOpp.name);
    return ser;
  }
  // for the UI: the bracket as it stands (null before the regular season ends, and for old 8-team brackets)
  function playoffView(st) {
    var pf = st && st.playoff; if (!pf || !pf.fmt || !pf.bracket) return null;
    var me = st.commish ? null : st.player.teamId, b = pf.bracket;
    var mv = function (m) {
      if (!m) return null;
      return { a: team(st, m.a), b: team(st, m.b), seedA: m.seedA, seedB: m.seedB, wa: m.wa, wb: m.wb, need: m.need, pi: m.pi, conf: m.conf,
        winner: m.winner, done: !!m.winner, mine: m.a === me || m.b === me, status: poStatus(st, m), games: m.g.slice() };
    };
    var confs = {};
    CONFS.forEach(function (c) {
      var x = pf.pi[c];
      confs[c] = { seeds: (pf.cseeds[c] || []).map(function (id, i) { return { seed: i + 1, team: team(st, id) }; }),
        playin: [mv(x.s78), mv(x.s910), mv(x.s8)].filter(Boolean),
        r1: (b.r1 || []).filter(function (m) { return m.conf === c; }).map(mv), r2: (b.r2 || []).filter(function (m) { return m.conf === c; }).map(mv),
        r3: (b.r3 || []).filter(function (m) { return m.conf === c; }).map(mv) };
    });
    var my = st.commish ? null : myPlayoffMatch(st);
    return { round: pf.round, roundName: PO_ROUNDS[pf.round] || 'Champions', rounds: PO_ROUNDS.slice(), conf: pf.conf, seed: pf.seed, alive: !!pf.alive, made: !!pf.made,
      confs: confs, final: mv(b.final), champion: b.champion ? team(st, b.champion) : null, mine: my ? mv(my) : null, over: pf.round >= 5 };
  }
  // old saves: a season stopped inside the old 8-team bracket restarts its playoffs in the new format, from the standings
  function upgradePlayoffs(st) {
    var pf = st.playoff;
    if (!pf || pf.fmt || !pf.bracket) return;
    if (st.phase === 'playoffs') { startPlayoffs(st); poCatchUp(st); if (!st.playoff.alive) { simRestOfPlayoffs(st); finalizeSeason(st, 'Missed playoffs'); } }
  }

  function finalizeSeason(st, result) {
    var e = curEntry(st);
    e.result = result; e.teamId = st.player.teamId;
    recordHistory(st);
    st.phase = 'offseason';
    st.offersCache = null;
    if (!st.fo && st.player.contract) st.player.contract.years = Math.max(0, (st.player.contract.years || 1) - 1);
    var c = st.player.contract, last = st.fo ? c && c.end <= st.season : !c || !c.years;
    if (st.commish) { cmSeasonDone(st); return; }
    addNews(st, 'Season ' + st.season + ' is in the books: ' + e.w + '-' + e.l + ', ' + result + '. ' + (last ? 'Your contract is up. Offers are coming in…' : 'The front offices go to work…'));
  }

  function seasonOver(st) { return !!st && st.phase === 'offseason'; }

  function seasonSummary(st) {
    var e = curEntry(st), sl = st.seasonLine, gp = Math.max(1, sl.gp), t = team(st, e.teamId) || myTeam(st);
    var r1 = function (x) { return Math.round(x * 10) / 10; };
    return { season: st.season, team: t, record: e.w + '-' + e.l, seed: (st.playoff && st.playoff.seed) || null,
      playoffs: e.result, line: { ppg: r1(sl.pts / gp), rpg: r1(sl.reb / gp), apg: r1(sl.ast / gp), gp: sl.gp,
        fgPct: sl.fga ? Math.round(sl.fgm / sl.fga * 100) : 0, ftPct: sl.fta ? Math.round(sl.ftm / sl.fta * 100) : 0 },
      awards: (e.awards || []).slice(), archetype: st.player.archetype,
      legend: st.player.legendSeason === st.season && st.player.legendOf ? { team: team(st, st.player.legendOf), nick: st.player.nickname } : null,
      nickname: st.player.nickname || null,
      champion: st.playoff && st.playoff.bracket && st.playoff.bracket.champion ? team(st, st.playoff.bracket.champion) : null };
  }

  function roleFor(o, t) {
    var r = t.roster.map(function (x) { return x.ovr; }).sort(function (a, b) { return b - a; });
    return o >= r[1] - 1 ? 'Star' : o >= (r[6] || r[r.length - 1]) - 2 ? 'Starter' : 'Bench';
  }
  function offers(st) {
    var FOo = FOMod();
    if (FOo && st.fo) {
      FOo.openOffseason(st);
      var v = FOo.offseasonView(st);
      return ((v && v.offers) || []).map(function (x) { return { teamId: x.tid, team: x.team, salary: x.amt, years: x.yrs, role: x.role === 'Rotation' ? 'Starter' : x.role }; });
    }
    var p = st.player, o = ovr(p);
    if (!st.offersCache || st.offersCache.season !== st.season) {
      var value = o - V4_OVR_SHIFT + p.fame * 0.15, reach = 60 + (value - 45) * 0.8, cur = p.teamId;
      var others = st.league.teams.filter(function (t) { return t.id !== cur; });
      var ok = others.filter(function (t) { return t.rating <= reach + 2; }).sort(function (a, b) { return b.rating - a.rating; });
      if (ok.length < 2) ok = others.slice().sort(function (a, b) { return a.rating - b.rating; }).slice(0, 2).reverse();
      var picks = [ok[0]].concat(shuffle(st, ok.slice(1, 10)).slice(0, ri(st, 1, 2)));
      var list = [cur].concat(picks.map(function (t) { return t.id; }));
      st.offersCache = { season: st.season, list: list.map(function (id, i) {
        var t = team(st, id), role = roleFor(o, t);
        var sal = (500 + Math.max(0, o - 40 - V4_OVR_SHIFT) * 40 + p.fame * 15) * (role === 'Star' ? 1.25 : role === 'Bench' ? 0.8 : 1) * (i === 0 ? 1 : 1 + rnd(st) * 0.15);
        return { teamId: id, salary: Math.round(sal / 50) * 50, years: ri(st, 1, 3), role: role };
      }) };
    }
    return st.offersCache.list.map(function (x) { return { teamId: x.teamId, team: team(st, x.teamId), salary: x.salary, years: x.years, role: x.role }; });
  }

  function signOffer(st, offer) {
    if (!offer || !team(st, offer.teamId)) return st;
    var FOs = FOMod();
    if (FOs && st.fo) { FOs.openOffseason(st); FOs.myAct(st, 'sign', offer.teamId); save(st); return st; }
    var p = st.player, t = team(st, offer.teamId), moved = t.id !== p.teamId;
    p.teamId = t.id;
    p.contract = { salary: Math.max(100, Math.round(offer.salary) || 800), years: clamp(offer.years || 1, 1, 5), role: offer.role || 'Starter' };
    fixNumberClash(st, t, p.number);
    addNews(st, (moved ? p.name + ' signs with the ' : p.name + ' re-signs with the ') + teamName(t) + ': ' + p.contract.years + ' yr, ' +
      '$' + fmtNum(p.contract.salary * 1000) + '/season (' + p.contract.role + ')');
    st.signed = st.season;
    save(st);
    return st;
  }

  // Off-season for the league: aging, development, retirements, a small draft for the worst teams.
  // v24: aging, development and retirement for the league (the front office runs it when the offseason opens)
  function ageLeague(st) {
    st.league.teams.forEach(function (t) {
      t.roster = t.roster.filter(function (p) { return agePlayer(st, t, p, null); });
      refreshTeam(t);
    });
  }
  function agePlayer(st, t, p, sn) {
        setTools(p);
        p.age++;
        var ride = legendChase(p) && p.age <= 41;   // contract v7: one last ride toward a 20th season with the team
        // v75: nobody retires out of his prime. The first summer he may go is 35, or two years into the decline if that is later.
        var down = declining(st, p, p.age), from = p.declSet || p.declAt || 99, ref = Math.max(35, from + 2);
        var retire = !ride && (p.age >= Math.max(41, p.declSet ? p.declSet + 2 : 0) || (down && p.age >= ref && (p.age >= ref + 3 || (chance(st, 0.35 + (p.age - ref) * 0.2) && !(p.superstar && p.age < ref + 1)))));
        if (ride && p.age >= 35 && p.yrs === LEGEND_RULE.years - 1) addNews(st, 'LAST RIDE: ' + p.name + ' (' + p.age + ') returns for a 20th season with the ' + t.name);
        if (retire) {
          if (p.legendOf && t.legend && t.legend.pid === p.id) t.legend.retired = st.season;
          if (p.superstar || p.star) addNews(st, (p.superstar ? 'LEGEND RETIRES: ' : '') + p.name + (p.nickname ? " '" + p.nickname + "'" : '') + ' retires from the ' + t.name + ' at ' + p.age);
          leaveLeague(st, p, t, 'retired');   // v37: kept (Tweeter account, honors) and judged for the Hall of Fame
          if (sn) delete sn[p.last];
          return false;
        }
        var d, tgt, ob = ovrFor(p.attrs, p.pos);
        if (p.declSet && down && p.age < 30) {   // the commissioner ended his prime early: no more growing, whatever his age
          tgt = clamp(ob + vetStep(st, p), 38, 99);
        } else if (p.pot) {   // v63: drafted players grow toward their potential (see potGrowth); the prime and the decline follow the same rules for everybody
          leap(st, t, p);
          var dp = potGrowth(st, p, ob); d = down ? dp : lackGrowth(st, p, ob, dp);
          tgt = clamp(ob + d, 38, Math.max(ob + Math.max(0, d - dp), Math.min(99, Math.round(trueTop(p)) + 1)));
        } else {
          d = p.age <= 22 ? ri(st, 1, 5) : p.age <= 25 ? Math.max(0, ri(st, -2, 3)) : p.age <= 29 ? primeStep(st, ob) : vetStep(st, p);
          if (p.age <= 25) d = Math.max(0, chanceRound(st, d * ToolsMod().learn(p)) );   // v108: nobody projected him, so the same two rules on the plain curve
          if (p.age <= 31 && !down && chance(st, Math.abs(ToolsMod().upside(p)) * 0.08)) d = Math.max(0, d + (ToolsMod().upside(p) > 0 ? 1 : -1));
          if (!p.superstar && ob + d > NON_SUPER_MAX + 3) d = Math.min(d, chance(st, 0.4) ? 1 : 0);   // rising stars can grow past the creation cap
          if (!down) d = lackGrowth(st, p, ob, d);
          tgt = clamp(ob + d, 38, p.superstar ? 99 : 92);
        }
        p.look = lookWithBody(p.look, p.pos);
        if (!down) tgt = Math.max(tgt, ob);   // whatever the ceilings above say, he does not get worse in his prime
        var before = p.cmCaps && copy(p.attrs), was = copy(p.attrs);
        if (p.peak) growTo(p, tgt); else developAttrs(p.attrs, p.look, p.pos, tgt, p.age, p.origin, ToolsMod().pull(p, tgt >= ob));
        if (!down && !before) p.attrs.pass = clamp(p.attrs.pass + ToolsMod().feel(p, p.attrs.pass - was.pass), was.pass, Math.max(was.pass, p.attrs.pass, capWithOrigin(p.look, 'pass', p.pos, p.origin)));   // v116: Passing follows how he reads the game
        if (!down && ovrFor(p.attrs, p.pos) < ovrFor(was, p.pos)) p.attrs = was;   // the attribute budget took more than the summer gave
        if (before) cmGrowSkills(p, before);
        setOvr(p, ovrFor(p.attrs, p.pos));
        if (p.peak && p.age >= 28) delete p.peak;   // his prime: the peak has done its job
        if (p.pot && skill(p) > p.pot) { if (!p.potB) p.potB = p.pot; p.pot = skill(p); }   // outgrew the scouts' projection
        ageTraits(st, p, p.age, false);
        ToolsMod().year(p, down, function () { return rnd(st); });
        var LK = LooksMod(), cut = LK && LK.year(p, down);
        if (cut && p.superstar && t.id && (p.seed + p.age) % 5 < 2) addNews(st, 'NEW LOOK: ' + p.name + ' shows up to ' + t.name + ' camp with ' + LK.says(cut));
        setArch(p, p.pos, p.archetype && p.archetype.id);
        return true;
  }
  // v63 (Shine): potential. A drafted player carries p.pot, the ceiling the scouts project (what the draft board shows), and
  // p.potX, a hidden -4..+4 for how much of it he really has (work ethic, luck, the body holding up). Each summer until 27
  // he closes part of the gap to pot + potX, a bigger part the older he gets, with a little noise: a 19-year-old 92 is a
  // 90ish player by 24-26. From 28 on it is the same prime and decline as every other player in the league.
  var POT_STEP = { 20: 0.28, 21: 0.3, 22: 0.33, 23: 0.36, 24: 0.4, 25: 0.45, 26: 0.5, 27: 0.55 };
  // Custom skills follow the same age curve independently of the overall scouting estimate.
  // Leave normal development intact for every other skill, and preserve veteran decline.
  function cmGrowSkills(p, before) {
    Object.keys(p.cmCaps).forEach(function (k) {
      var cap = p.cmCaps[k], gap = cap - before[k];
      if (p.age <= 27 && gap > 0) {
        p.attrs[k] = before[k] + Math.max(1, Math.round(gap * POT_STEP[clamp(p.age, 20, 27)]));
      } else p.attrs[k] = Math.min(cap, p.attrs[k]);
    });
  }
  // v107 (Shine: "give a reason a scout would pick a player with good athleticism"): the hidden part is no longer mostly luck.
  // Half of what potX was is left; the rest is his Athleticism (and a little his Build), which anybody can see (tools.js
  // upside, -4..+4). And a high IQ closes more of the gap each summer (learn, x0.7..1.3).
  // v108 (Shine: "it should mainly be iq effects how fast they develop and athleticism is how much more until they regress"):
  // measured from the projection he came with (potB), so outgrowing it does not raise it again, and the growing does not stop at
  // 28: whatever his Athleticism still has in him keeps coming, slower, until the year his decline starts.
  function trueTop(p) { return ToolsMod().room(p) + 1.3 + (p.potX || 0) * 0.4 + ToolsMod().upside(p); }   // (1.3: what the league as a whole used to gain by outgrowing projections over and over)
  // v155 (Shine: overlooked players who "could potentially have good potential"): THE LEAP. A projection is a guess, and now and then it is far
  // too low: after one of his first five seasons a young pro turns out to have a much higher ceiling than anybody thought. Who, when and how much is
  // read from the player himself (no dice), so nobody can know before it happens; hard workers, quick learners and athletes a little more often. Never
  // the ones who were promised everything already, and never against a potential the commissioner set by hand. p.lp = [season, POT before, POT after].
  var LEAP = 0.07, LEAP_TOP = 86;
  function seed01(p, s) { var k = s + p.id + ':' + p.seed, h = 2166136261; for (var i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
  function leap(st, t, p) {
    if (!p.pot || p.lp || p.potSet || p.cmCaps || p.declSet || p.age > 26 || p.exp == null || p.exp !== Math.floor(Math.pow(seed01(p, 'when'), 1.2) * 5) || p.col && p.col.gen === 1) return;
    var T = ToolsMod(), r = Math.max(T.room(p), skill(p)); if (r >= LEAP_TOP) return;
    var odds = LEAP * clamp(1 + (trait(p, 'hustle') - 50) * 0.02 + (T.learn(p) - 1) * 0.35 + (T.ath(p) - T.athPar(r)) * 0.01, 0.4, 2); if (seed01(p, 'leap') >= odds) return;
    var to = r + 5 + 15 * Math.pow(seed01(p, 'much'), 2); if (to > 91) to = 91 + (to - 91) * 0.35;
    var pk = copy(p.peak || p.attrs); ATTR_KEYS.forEach(function (k) { pk[k] = Math.max(pk[k], p.attrs[k]); }); developAttrs(pk, p.look, p.pos, Math.round(to), 22, p.origin, T.pull(p, true));
    var n = Math.min(Math.round(to), ovrFor(pk, p.pos)); if (n < r + 3) return;   // a body that cannot carry more has no leap in it
    p.lp = [st.season, p.pot, n]; if (p.col) p.col.lp = p.lp; p.peak = pk; p.pot = n; delete p.potB;
    p.ath = clamp(Math.round(p.ath + T.athPar(n) - T.athPar(r)), 25, 99); p.iq = clamp(Math.round(p.iq + T.iqPar(n, p.age) - T.iqPar(r, p.age)), 25, 99);   // his body and his head caught up: that is what the leap was
  }
  function leapNews(st) {   // opening night: the ones worth talking about
    st.league.teams.forEach(function (t) { t.roster.forEach(function (p) {
      var L = p.lp; if (!L || L[0] !== st.season - 1 || L[2] < 84 && L[2] - L[1] < 12) return; var h = humble(p);
      addNews(st, 'THE LEAP: ' + p.name + ' (' + t.abbr + ')' + (h ? ', ' + h + ',' : '') + ' came back a different player this summer. The scouts got him wrong: his potential goes from ' + L[1] + ' to ' + L[2]);
    }); });
  }
  // where an overlooked player came from, in words; nothing for the ones everybody knew
  function humble(p) {
    var d = p.draft, c = p.col, pk = d && d.s != null ? d.pick : null, late = pk === 0 || pk > 14, h = c && !c.pro && c.h != null && c.h <= 6 ? (c.h ? (c.h % 2 ? (c.h - 1) / 2 + '.5' : c.h / 2) + '-star' : 'unranked') + ' recruit' : '';
    if (!late && !(h && pk > 3)) return '';
    var w = late && pk === 0 ? 'went undrafted' : pk ? 'was the No. ' + pk + ' pick' : ''; return h ? (/^u/.test(h) ? 'an ' : 'a ') + h + ' who ' + w : pk ? 'the No. ' + pk + ' pick' : 'undrafted';
  }
  function lateGrowth(st, p, ob) {
    if (declining(st, p, p.age)) return vetStep(st, p);
    var gap = trueTop(p) - ob; if (gap < 1) return p.age <= 29 && gap > -2 ? primeStep(st, ob) : 0;
    return Math.min(4, chanceRound(st, gap * 0.45 * Math.max(1, ToolsMod().learn(p))));   // the slow ones catch up here: IQ is when, not how much
  }
  function potGrowth(st, p, ob) {
    var a = p.age;
    if (a >= 28) return lateGrowth(st, p, ob);
    var gap = trueTop(p) - ob, f = Math.min(0.9, POT_STEP[clamp(a, 20, 27)] * ToolsMod().learn(p) * (p.lp && p.lp[0] === st.season ? 1.5 : 1));   // v155: the summer of his leap
    if (gap <= 0) return gap > -2 ? primeStep(st, ob) : 0;
    var d = Math.round(gap * f + gauss(st) * 1.1);
    return clamp(d, 0, Math.ceil(gap));
  }
  function evolveLeague(st) {
    var table = standings(st), worst = table.slice(-6).map(function (r) { return r.team.id; }).reverse();
    st.league.teams.forEach(function (t) {
      var sn = {}, size0 = t.roster.length;
      t.roster.forEach(function (p) { sn[p.last] = 1; });
      t.roster = t.roster.filter(function (p) {
        return agePlayer(st, t, p, sn);
      });
      // refill to at least 12 with young players; the worst teams land a real prospect
      var di = worst.indexOf(t.id);
      if (di >= 0) {
        var pos = pick(st, POSITIONS), top = di === 0;
        var rk = genPlayer(st, { pos: pos, ovr: ri(st, top ? 70 : 62, top ? 76 : 70), age: ri(st, 19, 20), maxOvr: NON_SUPER_MAX }, sn);
        t.roster.push(rk);
        addNews(st, 'DRAFT: The ' + t.name + ' select ' + rk.name + ' (' + rk.pos + ', ' + fmtHeight(rk.look.heightIn) + ', ' + rk.archetype.name + ')' + (top ? ' with the #1 pick' : ''));
      }
      var need = {}; POSITIONS.forEach(function (ps) { need[ps] = 0; }); t.roster.forEach(function (x) { need[x.pos]++; });
      while (t.roster.length < Math.max(12, size0)) {
        var fpos = POSITIONS.slice().sort(function (x, y) { return need[x] - need[y]; })[0]; need[fpos]++;
        var r = genPlayer(st, { pos: fpos, ovr: ri(st, 54, 71), age: ri(st, 21, 27), maxOvr: NON_SUPER_MAX }, sn);
        t.roster.push(r);
      }
      while (t.roster.length > 16) {
        sortRoster(t);
        var cut = t.roster.length - 1;
        while (cut > 0 && legendChase(t.roster[cut])) cut--;
        t.roster.splice(cut, 1);
      }
      assignNumbers(st, t, t.id === st.player.teamId ? st.player.number : null);
      refreshTeam(t);
    });
    refreshSuperstars(st, true);
  }

  function startNextSeason(st) {
    if (st.phase !== 'offseason') return st;
    histDo('open', st);   // v159: an older save's book opens before last season is wiped
    var p = st.player;
    var deepRun = !!(st.playoff && (st.playoff.fmt ? st.playoff.made : st.playoff.seed));   // playoff experience (v64: the play-in alone doesn't count)
    var FOx = FOMod();
    var MnP = MoneyMod(); if (MnP) { try { MnP.payday(st, true); } catch (e0) { if (typeof console !== 'undefined') console.warn('payday', e0); } }   // v35: if nobody opened the summary
    if (FOx && st.fo) FOx.finishOffseason(st);   // v24: re-signings, the draft, free agency, trades, waivers
    st.season++; p.age++;
    if (st.commish) p.age = 25;   // v66: the commissioner league's placeholder never ages out of anything
    if (LooksMod()) LooksMod().staffYear(st);
    p.fame = Math.round(p.fame * 0.9); // buzz fades a little every summer
    ageTraits(st, p, p.age, deepRun);   // contract v8: experience calms you down, age slows the legs
    var mt = { ath: 50, iq: myTools(p).iq, age: p.age }; ToolsMod().year(mt, false, function () { return rnd(st); }); p.iq = mt.iq;   // v107: a year smarter
    if (!st.commish && declining(st, p, p.age)) {   // v75: your decline starts at 32-36 too, later if you still love the game
      ATTR_KEYS.forEach(function (k) {
        var athletic = k === 'dunk' || k === 'perD' || k === 'steal' || k === 'block' || k === 'layup';
        var d = athletic ? ri(st, 1, 3) : ri(st, 0, 1);
        if (d) p.attrs[k] = Math.max(ATTR_MIN, p.attrs[k] - d);
      });
      addNews(st, p.name + ' turns ' + p.age + '. The legs are a step slower.');
    }
    if (LooksMod() && !st.commish) LooksMod().mine(p);   // v115: the years show on you too
    refreshArchetype(st);
    seasonHighFlyers(st);   // v62: the league's high-flyer guards are a standing rule, not this season's five
    var Co = ColMod(); if (Co) Co.newYear(st);   // v103: a new school year
    // keep numbers stable for players already on the roster, only fix clashes with yours
    st.league.teams.forEach(function (t) { t.w = 0; t.l = 0; t.roster.forEach(function (r) { r._fixedNum = true; }); });
    if (FOx && st.fo) {
      st.league.teams.forEach(function (t) { assignNumbers(st, t, t.id === p.teamId ? p.number : null); refreshTeam(t); });
      refreshSuperstars(st, true);
    } else evolveLeague(st);
    leapNews(st);   // v155
    fixNumberClash(st, myTeam(st), p.number);
    if (!(FOx && st.fo) && (!p.contract || p.contract.years <= 0)) p.contract = { salary: (p.contract && p.contract.salary) || 800, years: 1, role: (p.contract && p.contract.role) || 'Starter' };
    st.schedule = makeSchedule(st);
    st.phase = 'regular';
    st.playoff = { round: 0, alive: false, seed: null, seeds: null, bracket: null };
    st.seasonLine = emptyLine();
    st.offersCache = null; st.awards = []; delete st.broadcast;
    archiveAll(st); st.gameLog = [];   // contract v9: last season's lines move into each player's career
    p.energy = 100;
    curEntry(st);
    histDo('summer', st);
    if (st.commish) cmNewSeason(st); else
    addNews(st, 'Season ' + st.season + ' tips off! ' + p.name + ' (OVR ' + ovr(p) + ', ' + p.archetype.name + ') leads the ' + myTeam(st).name + ' into a new year');
    save(st);
    return st;
  }

  function startGame(st) {
    if (!st || (st.broadcast && !st.broadcast.done) || !nextGame(st) || st.player.energy < 25) return null;
    if (allStarDue(st)) allStarSimAll(st);   // v65: nobody plays through the All-Star break (a skipped weekend is simulated)
    return new GameSession(st);
  }

  function kit(st, t) {
    t = t ? team(st, t) : myTeam(st);
    return { primary: t.primary, secondary: t.secondary, number: st.player.number };
  }

  // ---- v24: helpers the front office borrows, and its calls for the UI (each one saves when it changes something)
  function fitNumber(st, t, p) {
    if (!p) { fixNumberClash(st, t, st.player.number); return; }
    var M = HistMod(), used = M ? M.taken(t) : {};   // v159: nobody new gets a retired number
    t.roster.forEach(function (q) { if (q !== p) used[q.number] = 1; });
    if (t.id === st.player.teamId && !st.commish) used[st.player.number] = 1;
    if (p.number == null || used[p.number]) {
      var n, tries = 0;
      do { n = tries < 30 ? pick(st, COMMON_NUMS) : ri(st, 0, 99); tries++; } while (used[n] && tries < 300);
      p.number = n;
    }
  }
  function splitSeason(st, p) { if (p.sx && p.sx.s === st.season && p.sx.r && p.sx.r[0]) archiveStats(p); }   // traded mid-season: one row per team
  // v63: a draft prospect; pot (optional) is his projected ceiling, potX the hidden part of it (see potGrowth)
  // v63: a prospect with a ceiling is generated as the player he can become (his peak, p.peak: the ratings at his POT,
  // shaped like any generated player of that level) and drafted as a scaled-down version of it. Each summer he grows back
  // toward that peak (growTo), so a POT is always reachable by his body. potX can carry him a little past it.
  function blendAttrs(from, to, g) { var a = {}; ATTR_KEYS.forEach(function (k) { a[k] = clamp(Math.round(from[k] + (to[k] - from[k]) * g), ATTR_MIN, ATTR_MAX); }); return a; }
  function scaleAttrs(from, to, pos, target) {   // the point on the way from `from` to `to` whose OVR is target
    if (ovrFor(from, pos) >= target) return copy(from);
    if (ovrFor(to, pos) <= target) return copy(to);
    var lo = 0, hi = 1;
    for (var it = 0; it < 24; it++) { var mid = (lo + hi) / 2; if (ovrFor(blendAttrs(from, to, mid), pos) < target) lo = mid; else hi = mid; }
    var aL = blendAttrs(from, to, lo), aH = blendAttrs(from, to, hi);
    return Math.abs(ovrFor(aL, pos) - target) < Math.abs(ovrFor(aH, pos) - target) ? aL : aH;
  }
  function growTo(p, tgt) {
    if (p.peak && tgt > skill(p) && skill(p) < ovrFor(p.peak, p.pos)) {
      var a, top = copy(p.peak); ATTR_KEYS.forEach(function (k) { top[k] = Math.max(top[k], p.attrs[k]); });   // v116: a rating already past his projection (Passing, for a smart one) stays, and counts
      a = scaleAttrs(p.attrs, top, p.pos, tgt);
      ATTR_KEYS.forEach(function (k) { p.attrs[k] = Math.max(p.attrs[k], a[k]); });
      if (ovrFor(p.attrs, p.pos) >= tgt) return;
    }
    developAttrs(p.attrs, p.look, p.pos, tgt, p.age, p.origin, ToolsMod().pull(p, true));
  }
  function genProspect(st, pos, o, age, pot, quick) {
    if (!pot) return genPlayer(st, { pos: pos, ovr: clamp(o, 48, 80), age: age, maxOvr: NON_SUPER_MAX }, {});
    var want = clamp(Math.round(pot), 50, 99), p = null, way = forwardStyle(st, pos, want);
    for (var k = 0; k < (want >= 88 ? 10 : 1) && !(p && p.ovr >= want); k++) {   // a frame that can carry a star's ceiling
      var q = genPlayer(st, { pos: pos, ovr: want, age: age, quick: quick, way: way }, {});
      if (!p || q.ovr > p.ovr) p = q;
    }
    p.pot = p.ovr; p.peak = copy(p.attrs);
    var floor = {}; ATTR_KEYS.forEach(function (k) { floor[k] = GEN_FLOOR; });
    p.attrs = scaleAttrs(floor, p.peak, pos, clamp(Math.round(o), 45, p.pot));
    p.ovr = ovrFor(p.attrs, pos);
    p.potX = clamp(Math.round(gauss(st) * 1.7), -4, 4);
    if (!way) { delete p.ath; delete p.iq; setTools(p); }   // read again, from the player he can become
    setArch(p, pos);
    return p;
  }
  function genFringe(st, t, pos) { var sn = {}; t.roster.forEach(function (q) { sn[q.last] = 1; }); return genPlayer(st, { pos: pos, ovr: ri(st, 55, 66), age: ri(st, 22, 28), maxOvr: NON_SUPER_MAX }, sn); }
  (function () {
    var F = FOMod();
    if (F) F.bind({ rnd: rnd, seasonPace: seasonPace, team: team, myTeam: myTeam, ovr: ovr, skill: skill, eyeOvr: eyeOvr, myEye: myEye, addNews: addNews, standings: standings, confOf: confOf, refreshTeam: refreshTeam,
      seasonAvg: seasonAvg, myHonors: myHonors, legendChase: legendChase, makeCoach: makeCoach, POSITIONS: POSITIONS, ageLeague: ageLeague,
      findAny: findAny, splitSeason: splitSeason, fitNumber: fitNumber, genFringe: genFringe, leaveLeague: leaveLeague });
    var Co = ColMod();   // v103
    if (Co) Co.bind({ findAny: findAny, posStars: posStars, posLack: posLack, POS_AT: POS_AT, genProspect: genProspect, roundOut: roundOut, growTo: growTo, ovrFor: ovrFor, setArch: setArch, makeTraits: makeTraits, addNews: addNews, yearOf: yearOf, fmtHeight: fmtHeight, leaveLeague: leaveLeague, LAST: LAST,
      names: function (st) { return (st.league._names = st.league._names || buildNameSet(st)); },
      agePro: function (st, p) { agePlayer(st, { name: '', roster: [] }, p, null); } });
  })();
  function foCall(name, saves) {
    return function (st, a, b, c, d) {
      var F = FOMod(); if (!F || !st) return null;
      F.ensure(st);
      var r = F[name](st, a, b, c, d);
      if (saves && name === 'myAct' && st.phase === 'offseason') leagueSummer(st);   // v32
      if (saves) save(st);
      return r;
    };
  }
  function foOpen(st) { var F = FOMod(); if (!F || !st || st.phase !== 'offseason') return null; F.ensure(st); F.openOffseason(st); leagueSummer(st); save(st); return F.offseasonView(st); }

  // ------------------------------------------------------------------ v65 (Shine): ALL-STAR WEEKEND
  // Halfway through the regular season the league stops for a weekend. The All-Stars are named from the first half (your
  // rating, your team's record and how you've actually played), twelve a side: East against West when the league has
  // conferences (team.conf), otherwise the two top vote-getters draft their teams. Saturday is the three-point contest
  // (contest.js), the eight best shooters by rating and by this season's shooting; Sunday is the All-Star Game. The same
  // picks are the season's All-Star honours at the end of the year. Every rule reads ratings and stats, never names.
  var AS_SIDE = 12, AS_FIELD = 8;
  var nodeContest = null;
  try { if (typeof window === 'undefined' && typeof require === 'function') nodeContest = require('./contest.js'); } catch (e) { nodeContest = null; }
  function ContestMod() { return (typeof window !== 'undefined' && window.HR && window.HR.Contest) || nodeContest; }
  var AS_KITS = { East: { primary: '#1f4fd1', secondary: '#f4f1ff' }, West: { primary: '#d42a3c', secondary: '#f4f1ff' }, A: { primary: '#1f4fd1', secondary: '#f4f1ff' }, B: { primary: '#d42a3c', secondary: '#f4f1ff' } };
  function asBreakAt(st) { var n = (st.schedule || []).length; return n ? Math.max(1, Math.round(n * 0.5)) : 0; }
  function asPlayed(st) { return (st.schedule || []).filter(function (g) { return g.played; }).length; }
  function asCur(st) { var A = st && st.allStar; return A && A.season === st.season ? A : null; }
  function allStarDue(st) {
    if (!st || !st.player || st.phase !== 'regular' || !st.schedule || st.schedule.length < 2) return false;
    var n = asPlayed(st); if (n < asBreakAt(st) || n >= st.schedule.length) return false;
    var A = asCur(st); return !(A && A.done);
  }
  function asMyLine(st) {
    var sl = st.seasonLine || emptyLine(), g = Math.max(1, sl.gp);
    return { g: sl.gp, pts: sl.pts / g, reb: sl.reb / g, ast: sl.ast / g, stl: (sl.stl || 0) / g, blk: (sl.blk || 0) / g, tpm: sl.tpm || 0, tpa: sl.tpa || 0 };
  }
  function asLineOf(st, q) {
    var a = seasonAvg(st, q); if (!a || !a.g) return null;
    return { g: a.g, pts: a.pts || 0, reb: a.reb || 0, ast: a.ast || 0, stl: a.stl || 0, blk: a.blk || 0, tpm: (a.tpm || 0) * a.g, tpa: (a.tpa || 0) * a.g };
  }
  function asForm(L) {
    if (!L || !L.g) return 0;
    return clamp((L.pts - 14) * 0.22 + (L.reb - 6) * 0.12 + (L.ast - 4) * 0.16 + (L.stl + L.blk - 1.5) * 0.3, -3, 5);
  }
  function isGuard(pos) { return pos === 'PG' || pos === 'SG'; }
  function isBig(pos) { return pos === 'PF' || pos === 'C'; }
  // the best n of a pool with at least three guards and three bigs (a team that can play a real game)
  function asPickSide(pool, n) {
    var out = [], left = pool.slice(), hg = 0, hb = 0;
    while (out.length < n && left.length) {
      var slots = n - out.length, needG = Math.max(0, 3 - hg), needB = Math.max(0, 3 - hb), i = 0;
      if (needG + needB >= slots) {
        i = -1;
        for (var k = 0; k < left.length; k++) if ((needG && isGuard(left[k].pos)) || (needB && isBig(left[k].pos))) { i = k; break; }
        if (i < 0) i = 0;
      }
      var x = left.splice(i, 1)[0]; out.push(x); if (isGuard(x.pos)) hg++; if (isBig(x.pos)) hb++;
    }
    // starters: two guards and three frontcourt players, the rest off the bench, best first
    var g2 = out.filter(function (x) { return isGuard(x.pos); }).slice(0, 2), f3 = out.filter(function (x) { return !isGuard(x.pos); }).slice(0, 3);
    var st5 = g2.concat(f3); out.forEach(function (x) { if (st5.length < 5 && st5.indexOf(x) < 0) st5.push(x); });
    return st5.concat(out.filter(function (x) { return st5.indexOf(x) < 0; }));
  }
  function asNameOf(st, id) { if (id === 'me') return st.player.name; var q = findAny(st, id); return q ? q.name : 'Somebody'; }
  function asSelect(st) {
    var me = myTeam(st), pool = [], my = asMyLine(st), played = asPlayed(st);
    st.league.teams.forEach(function (t) {
      var tp = (t.w + t.l) ? t.w / (t.w + t.l) : 0.5;
      t.roster.forEach(function (q) { pool.push({ id: q.id, pos: q.pos, tid: t.id, conf: t.conf || null, s: q.ovr + (tp - 0.5) * 8 + asForm(asLineOf(st, q)) + gauss(st) * 1.0 }); });
    });
    if (!st.commish && my.g >= Math.max(1, Math.ceil(played * 0.5))) {
      var mp = (me.w + me.l) ? me.w / (me.w + me.l) : 0.5;
      pool.push({ id: 'me', pos: st.player.position, tid: me.id, conf: me.conf || null, s: ovr(st.player) + (mp - 0.5) * 8 + asForm(my) + gauss(st) * 1.0 });
    }
    pool.sort(function (a, b) { return b.s - a.s; });
    var confs = {}; st.league.teams.forEach(function (t) { if (t.conf) confs[t.conf] = 1; });
    var cn = Object.keys(confs).sort(), sides;
    if (cn.length === 2) {
      sides = cn.map(function (c) {
        var list = asPickSide(pool.filter(function (x) { return x.conf === c; }), AS_SIDE);
        return { key: c, name: c.toUpperCase(), abbr: c.slice(0, 1).toUpperCase() + 'ST', ids: list.map(function (x) { return x.id; }), tids: list.map(function (x) { return x.tid; }) };
      });
    } else {
      // no conferences: the two top vote-getters are captains and draft their teams (snake order)
      var top = asPickSide(pool, AS_SIDE * 2).slice().sort(function (a, b) { return b.s - a.s; }), A = [], B = [];
      top.forEach(function (x, i) { var r = i % 4; (r === 0 || r === 3 ? A : B).push(x); });
      sides = [A, B].map(function (L, k) {
        var cap = L[0], last = String(asNameOf(st, cap.id)).split(' ').pop(), list = asPickSide(L, L.length);
        return { key: k ? 'B' : 'A', name: 'TEAM ' + last.toUpperCase(), abbr: last.slice(0, 3).toUpperCase(), captain: cap.id, ids: list.map(function (x) { return x.id; }), tids: list.map(function (x) { return x.tid; }) };
      });
    }
    return sides;
  }
  function asShooters(st) {   // the three-point field: the best shooters by rating and by how they've shot this season
    var pool = [], my = asMyLine(st);
    var sc = function (three, L) {
      var tpa = L && L.g ? L.tpa / L.g : 0, pct = L && L.tpa >= 8 ? L.tpm / L.tpa * 100 : 35;
      return three + clamp((pct - 36) * 0.3, -4, 5) + clamp((tpa - 3.5) * 0.5, -2, 3) + gauss(st) * 1.2;
    };
    st.league.teams.forEach(function (t) { t.roster.forEach(function (q) { if ((q.attrs.three || 0) >= 60) pool.push({ id: q.id, s: sc(q.attrs.three, asLineOf(st, q)) }); }); });
    if (!st.commish && (st.player.attrs.three || 0) >= 60 && my.g >= 1) pool.push({ id: 'me', s: sc(st.player.attrs.three, my) });
    pool.sort(function (a, b) { return b.s - a.s; });
    return pool.slice(0, AS_FIELD).map(function (x) { return x.id; });
  }
  function asSetup(st) {
    var A = asCur(st); if (A) return A;
    var sides = asSelect(st);
    A = st.allStar = { season: st.season, at: asPlayed(st), sides: sides, field: asShooters(st), contest: null, game: null, done: false };
    var inAS = sides.some(function (s) { return s.ids.indexOf('me') >= 0; }), in3 = A.field.indexOf('me') >= 0;
    addNews(st, 'ALL-STAR WEEKEND: the ' + sides[0].name + ' and ' + sides[1].name + ' rosters are out. ' + sides.map(function (s) {
      return asNameOf(st, s.ids[0]); }).join(' and ') + ' lead the voting');
    if (inAS) addNews(st, 'ALL-STAR: ' + st.player.name + ' is named an All-Star' + (myHonors(st).asAll ? '' : ' for the first time') + '!');
    if (in3) addNews(st, 'THREE-POINT CONTEST: ' + st.player.name + ' is in the field on Saturday night');
    save(st);
    return A;
  }
  // a contestant / All-Star as the live game and the contest want him
  function asEntry(st, id, kitTeam) {
    var p = st.player;
    if (id === 'me') {
      var mt = myTeam(st);
      return { id: 'me', isMe: true, name: p.name, last: String(p.name).split(' ').pop(), pos: p.position, attrs: p.attrs, look: p.look, ovr: ovr(p), number: p.number,
        traits: p.traits || makeTraits('normal'), tendOv: p.tendOv || undefined, gene: !!p.gene, nickname: p.nickname || null, team: { id: mt.id, abbr: mt.abbr, primary: mt.primary, secondary: mt.secondary },
        star: true, superstar: false, archetype: (p.archetype && p.archetype.name) || '' };
    }
    var q = findAny(st, id); if (!q) return null;
    var t = null; st.league.teams.forEach(function (x) { if (x.roster.indexOf(q) >= 0) t = x; });
    var o = { id: q.id, name: q.name, last: q.last, pos: q.pos, attrs: q.attrs, look: q.look, ovr: q.ovr, number: q.number, traits: q.traits, nickname: q.nickname || null,
      team: t ? { id: t.id, abbr: t.abbr, primary: t.primary, secondary: t.secondary } : null, isMe: false, star: !!q.star, superstar: !!q.superstar,
      archetype: (q.archetype && q.archetype.name) || '' };
    if (kitTeam) o.kit = { primary: kitTeam.primary, secondary: kitTeam.secondary };
    return o;
  }
  function allStarView(st) {
    if (!st || !st.player) return null;
    var A = asCur(st); if (!A && !allStarDue(st)) return null;
    A = asSetup(st);
    var side = function (s) {
      return { key: s.key, name: s.name, abbr: s.abbr, kit: AS_KITS[s.key] || AS_KITS.A, captain: s.captain || null,
        players: s.ids.map(function (id, i) { var e = asEntry(st, id); return e ? { id: id, name: e.name, pos: e.pos, ovr: e.ovr, me: !!e.isMe, team: e.team, starter: i < 5, look: e.look, number: e.number, nickname: e.nickname } : null; }).filter(Boolean) };
    };
    return { season: st.season, due: allStarDue(st), done: !!A.done, sides: A.sides.map(side), field: A.field.map(function (id) { var e = asEntry(st, id); return e ? { id: id, name: e.name, me: !!e.isMe, three: e.attrs.three, team: e.team, look: e.look, number: e.number } : null; }).filter(Boolean),
      contest: A.contest, game: A.game, mineAS: A.sides.some(function (s) { return s.ids.indexOf('me') >= 0; }), mine3: A.field.indexOf('me') >= 0 };
  }
  function allStarContestField(st) { var A = asSetup(st); return A.field.map(function (id) { return asEntry(st, id); }).filter(Boolean); }
  function asFinish(st) {
    var A = asCur(st); if (!A || A.done || !A.contest || !A.game) return;
    A.done = true;
    // A watched weekend and a bulk sim both count as one commissioner night.
    if (st.commish) {
      st.commish.n = (st.commish.n || 0) + 1;
      st.commish.last = { phase: st.phase, games: [], label: 'All-Star Weekend',
        allStar: { mvp: A.game.mvp ? A.game.mvp.name : null, contest: A.contest.winnerName || null } };
    }
    st.player.energy = Math.min(100, st.player.energy + 30);
    st.league.asHist = st.league.asHist || [];
    st.league.asHist.unshift({ s: st.season, three: A.contest.winner ? { id: A.contest.winner, name: A.contest.winnerName } : null,
      game: { a: A.sides[0].name, b: A.sides[1].name, sa: A.game.score[0], sb: A.game.score[1], mvp: A.game.mvp } });
    st.league.asHist = st.league.asHist.slice(0, 40);
    addNews(st, 'The All-Star break is over: back to the race. Rested legs: energy +30');
  }
  function allStarContestDone(st, res) {
    var A = asSetup(st); if (A.contest) return A.contest;
    A.contest = { winner: res && res.winner || null, winnerName: res && res.winnerName || null, rounds: res && res.rounds || [] };
    var w = A.contest.winner;
    if (w === 'me') { st.player.fame = clamp(st.player.fame + 3, 0, 100); st.player.tpc = (st.player.tpc || 0) + 1; addNews(st, 'THREE-POINT CHAMPION: ' + st.player.name + ' wins the contest!'); }
    else if (w) { var q = findAny(st, w); if (q) q.tpc = (q.tpc || 0) + 1; addNews(st, 'THREE-POINT CONTEST: ' + A.contest.winnerName + ' wins it' + (A.field.indexOf('me') >= 0 ? '; ' + st.player.name + ' comes up short' : '')); }
    if (w !== 'me' && A.field.indexOf('me') >= 0) st.player.fame = clamp(st.player.fame + 1, 0, 100);
    asFinish(st); save(st);
    return A.contest;
  }
  function allStarContestSim(st) {
    var C = ContestMod(), f = allStarContestField(st);
    var r = C && f.length >= 2 ? C.simulate(f, function () { return rnd(st); }) : { winner: f[0] ? f[0].id : null, winnerName: f[0] ? f[0].name : null, rounds: [] };
    return allStarContestDone(st, r);
  }
  // Sunday: a live game session (the exhibition shape) with both twelve-man benches
  function asTeam(st, s, k) {
    var kit = AS_KITS[s.key] || (k ? AS_KITS.B : AS_KITS.A), best = null;
    s.tids.forEach(function (tid) { var t = team(st, tid); if (t && (!best || t.w - t.l > best.w - best.l)) best = t; });
    var ros = s.ids.map(function (id) { return id === 'me' ? null : findAny(st, id); }).filter(Boolean);
    var avg = ros.length ? ros.reduce(function (a, q) { return a + q.ovr; }, 0) / ros.length : 80;
    return { id: 'as' + s.key, city: s.key === 'East' || s.key === 'West' ? s.key : 'Team', name: s.key === 'East' || s.key === 'West' ? 'All-Stars' : s.name.replace(/^TEAM /, ''),
      abbr: s.abbr, primary: kit.primary, secondary: kit.secondary, emblem: k ? 3 : 1, rating: Math.round(avg), w: 0, l: 0, coach: best ? best.coach : null, roster: ros, titles: [], allstar: true };
  }
  function allStarGame(st) {
    var A = asSetup(st), C = CoachMod();
    var mi = A.sides[1].ids.indexOf('me') >= 0 ? 1 : 0, S = [A.sides[mi], A.sides[1 - mi]];
    var T = S.map(function (s, k) { return asTeam(st, s, k); });
    var full = S.map(function (s, k) { return s.ids.map(function (id) { return asEntry(st, id, T[k]); }).filter(Boolean); });
    var pub = function (x) { return { id: x.id, name: x.name, last: x.last, number: x.number, pos: x.pos, look: x.look, isMe: !!x.isMe, star: true, superstar: !!x.superstar, ovr: x.ovr, nickname: x.nickname, archetype: x.archetype, kit: x.kit }; };
    var plan = function (t, list) { try { return C ? C.planFor(t, list.map(function (x) { return x.isMe ? meEntry(st) : findAny(st, x.id); }).filter(Boolean)) : null; } catch (e) { return null; } };
    var lu = { us: full[0].slice(0, 5), them: full[1].slice(0, 5) };
    return { exhibition: true, allstar: true, my: T[0], opp: T[1], home: true, lu: lu, bench: { us: full[0].slice(5), them: full[1].slice(5) }, mine: full[0].some(function (x) { return x.isMe; }),
      lineups: { us: lu.us.map(pub), them: lu.them.map(pub) }, gplan: { us: plan(T[0], full[0]), them: plan(T[1], full[1]) }, score: { us: 0, them: 0 }, myLine: {}, sat: false, flip: mi === 1 };
  }
  // res: { score: [us, them], lines: [{ id, pts, reb, ast, side 0|1 }], live } in allStarGame's order (us = your side)
  function allStarGameDone(st, res) {
    var A = asSetup(st); if (A.game) return A.game;
    var flip = A.sides[1].ids.indexOf('me') >= 0, sc = res.score.slice();
    var lines = (res.lines || []).map(function (L) { return { id: L.id, pts: L.pts | 0, reb: L.reb | 0, ast: L.ast | 0, side: flip ? 1 - L.side : L.side }; });
    if (flip) sc.reverse();
    var win = sc[0] >= sc[1] ? 0 : 1;
    var best = null; lines.forEach(function (L) { var v = L.pts + L.reb * 0.5 + L.ast * 0.7 + (L.side === win ? 6 : 0); if (!best || v > best.v) best = { v: v, L: L }; });
    var mvp = best ? { id: best.L.id, name: asNameOf(st, best.L.id), pts: best.L.pts, reb: best.L.reb, ast: best.L.ast } : null;
    A.game = { score: sc, win: win, mvp: mvp, live: !!res.live, top: lines.slice().sort(function (a, b) { return b.pts - a.pts; }).slice(0, 6).map(function (L) { return { id: L.id, name: asNameOf(st, L.id), pts: L.pts, reb: L.reb, ast: L.ast, side: L.side }; }) };
    addNews(st, 'ALL-STAR GAME: the ' + A.sides[win].name + ' win ' + Math.max(sc[0], sc[1]) + '-' + Math.min(sc[0], sc[1]) + (mvp ? '. ' + mvp.name + ' is MVP with ' + mvp.pts + ' points' : ''));
    var mine = lines.filter(function (L) { return L.id === 'me'; })[0];
    if (mine) {
      st.player.fame = clamp(st.player.fame + (mvp && mvp.id === 'me' ? 4 : 1), 0, 100);
      if (mvp && mvp.id === 'me') { st.player.asgMvp = (st.player.asgMvp || 0) + 1; addNews(st, 'ALL-STAR MVP: ' + st.player.name + ' takes home the trophy (' + mine.pts + ' pts)'); }
      var xp = xpAmt(st, 40 + mine.pts * 2, 1); gainXP(st, xp); A.game.xp = xp;
    } else if (mvp) { var q = findAny(st, mvp.id); if (q) q.asgMvp = (q.asgMvp || 0) + 1; }
    asFinish(st); save(st);
    return A.game;
  }
  // nobody watched: a fair score and a box for the 24 (shooting and finishing decide who scores)
  function allStarGameSim(st) {
    var A = asSetup(st), lines = [], sc = [0, 0];
    A.sides.forEach(function (s, k) {
      var es = s.ids.map(function (id) { return asEntry(st, id); }).filter(Boolean);
      var str = es.reduce(function (a, e) { return a + e.ovr; }, 0) / Math.max(1, es.length);
      sc[k] = Math.round(168 + (str - 84) * 1.2 + gauss(st) * 9);
      var w = es.map(function (e, i) { var a = e.attrs; return Math.pow(Math.max(5, e.ovr - 62), 1.4) * (i < 5 ? 1.35 : 1) * (0.9 + (a.three + a.dunk) / 400) * (0.6 + rnd(st) * 0.8); });
      var tw = w.reduce(function (a, b) { return a + b; }, 0) || 1;
      es.forEach(function (e, i) { var a = e.attrs; lines.push({ id: e.id, side: k, pts: Math.round(sc[k] * w[i] / tw), reb: Math.round((a.reb / 14) * (0.6 + rnd(st) * 0.8)), ast: Math.round((a.pass / 13) * (isGuard(e.pos) ? 1.2 : 0.6) * (0.6 + rnd(st) * 0.8)) }); });
      sc[k] = lines.filter(function (L) { return L.side === k; }).reduce(function (a, L) { return a + L.pts; }, 0);
    });
    if (sc[0] === sc[1]) { sc[0] += 2; lines.filter(function (L) { return L.side === 0; })[0].pts += 2; }
    var flip = A.sides[1].ids.indexOf('me') >= 0;   // allStarGameDone takes "your side first"
    return allStarGameDone(st, { score: flip ? [sc[1], sc[0]] : sc, lines: lines.map(function (L) { return { id: L.id, pts: L.pts, reb: L.reb, ast: L.ast, side: flip ? 1 - L.side : L.side }; }), live: false });
  }
  function allStarSimAll(st) {
    if (!allStarDue(st)) return false;
    asSetup(st);
    var A = asCur(st);
    if (!A.contest) allStarContestSim(st);
    if (!A.game) allStarGameSim(st);
    return true;
  }
  // the season's All-Star honours are the weekend's picks (old saves without a weekend fall back to the old rule)
  function asMidSel(st, asPool) {
    var A = asCur(st); if (!A || !A.sides) return null;
    var out = [];
    A.sides.forEach(function (s) { s.ids.forEach(function (id) {
      if (id === 'me') { out.push({ me: true, t: myTeam(st) }); return; }
      var hit = asPool.filter(function (x) { return !x.me && x.p.id === id; })[0] || (findAny(st, id) ? { p: findAny(st, id), t: null } : null);
      if (hit) out.push(hit);
    }); });
    return out.length ? out : null;
  }

  // ------------------------------------------------------------------ v66 (Shine): COMMISSIONER MODE
  // "instead of being a player you're the commissioner and can sim through games, the season, edit players ... add
  // players to the draft, teams, or free agency" / "more of a creative mode". The league is an ordinary league (the same
  // sims, front offices, trade deadline, All-Star weekend, playoffs, drafts and free agency, season after season) with
  // nobody of yours in it: st.commish marks it, and st.player is a placeholder kept off every roster, payroll, award, list
  // and jersey number. It is saved under its own key (CM_KEY), so a career in the same browser is never touched.
  function cmOn(st) { return !!(st && st.commish); }
  function cmNew(opts) {
    opts = opts || {};
    var st = newCareer({ name: 'Commissioner', noSave: true, seed: opts.seed });
    var p = st.player, F = FOMod();
    st.commish = { v: 1, last: null, started: st.season, fate: strHash('fate:' + st.rng) };
    p.ghost = 1; p.number = -1; p.age = 25; p.energy = 100;
    if (F && st.fo) p.contract = { amt: F.MIN_SAL, start: 1, end: 99999, signed: 1, team: p.teamId, role: 'Starter' };
    st.fo && (st.fo.adds = []);
    st.news = [];
    addNews(st, 'COMMISSIONER: Season ' + st.season + ' is yours. Sim it, edit anybody, add players anywhere');
    cmSettle(st);
    if (!opts.noSave) save(st);
    return st;
  }
  function cmLoad() {
    var st = load(CM_KEY); if (!st || !st.commish) return null;
    if (!st.commish.fate) st.commish.fate = strHash('fate:' + st.rng);   // a league from before v88
    cmSettle(st);
    return st;
  }
  function cmReset() { try { var ls = getLS(); if (ls) ls.removeItem(CM_KEY); } catch (e) { /* ignore */ } }
  function cmSeasonDone(st) {
    var b = st.playoff && st.playoff.bracket, c = b && b.champion ? team(st, b.champion) : null;
    addNews(st, 'Season ' + st.season + ' is in the books' + (c ? ': the ' + teamName(c) + ' are champions' : '') + '. The draft and free agency are next');
  }
  // everybody's birthdays so far are settled, so a decline the card says has begun stays begun
  function cmSettle(st) { cmList(st).forEach(function (x) { declining(st, x.p, x.p.age); if (LooksMod()) LooksMod().aged(x.p); }); }
  function cmNewSeason(st) {
    cmSettle(st);
    var best = st.league.teams.slice().sort(function (a, b) { return b.rating - a.rating; })[0];
    addNews(st, 'Season ' + st.season + ' tips off! The ' + teamName(best) + ' (' + best.rating + ') are the team to beat');
  }
  // v137 (Shine: "let me pick two teams and it will tell me what dates they play each other and I can sim to it"): the
  // commissioner's league has a calendar. Until now only the placeholder's team had a schedule and the other games of a
  // night were drawn that night, so nobody could say when two teams would meet. Now every night left in the season is
  // set ahead: st.commish.cal = { s: season, n: nights, from: the first night it covers, t: [team ids],
  // g: [night -> [home, away, home, away, ...] as indexes into t], r: [night -> [home pts, away pts, ...] once played] }.
  // It is built around the placeholder's schedule (which still drives the nights) and around a night whose games are
  // already drawn, from the league as it is: the other conference about twice, your own three or four times (the same
  // shares as buildSchedule), rematches kept apart, hosts taking turns, half of everybody's games at home. The dice are
  // its own, so the save's are not advanced.
  var CAL_ITERS = 50;   // trades tried for every game on the calendar
  var CAL_NEAR = 13 / 7;   // a team of your conference comes up this many times as often as one of the other (52 in 14 against 30 in 15)
  function calDice(seed) { var x = seed >>> 0; return function () { x = (x + 0x6D2B79F5) >>> 0; var t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function calGap(g) { return g <= 1 ? 6 : g === 2 ? 4 : g === 3 ? 2.5 : g < 8 ? (8 - g) * 0.3 : 0; }
  function calBuild(st, k0, old) {
    var ids = st.league.teams.map(function (t) { return t.id; }), R = ids.length, N = R + R % 2, n = st.schedule.length, me = ids.indexOf(st.player.teamId);
    var cal = { s: st.season, n: n, from: old ? Math.min(old.from || 0, k0) : k0, t: ids, g: [], r: [] }, i, j, k, p, t;
    for (k = 0; k < n; k++) { cal.g[k] = (old && k < k0 && old.g[k]) || null; cal.r[k] = (old && k < k0 && old.r[k]) || null; }
    if (me < 0 || k0 >= n) return cal;
    var rnd = calDice(strHash('cal:' + ((st.commish && st.commish.fate) || 0) + ':' + st.season + ':' + k0 + ':' + n));
    var P = function (a, b) { return a < b ? a * N + b : b * N + a; };
    var opp = [], oh = [], left = n - k0;
    for (k = k0; k < n; k++) { var sg = st.schedule[k], oi = ids.indexOf(sg.opp && sg.opp.id ? sg.opp.id : sg.opp); if (oi < 0 || oi === me) return cal; opp[k] = oi; oh[k] = sg.home ? 1 : 0; }
    // how often two teams should meet in what is left of the season
    var conf = ids.map(function (id) { return confOf(id); }), W = function (a, b) { return a >= R || b >= R ? 1 : conf[a] === conf[b] ? CAL_NEAR : 1; }, sumW = [], tgt = new Float64Array(N * N);
    for (i = 0; i < N; i++) { sumW[i] = 0; for (j = 0; j < N; j++) if (i !== j) sumW[i] += W(i, j); }
    for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) tgt[i * N + j] = left * W(i, j) * 0.5 * (1 / sumW[i] + 1 / sumW[j]);
    var cnt = new Int16Array(N * N), met = [], lock = new Int8Array(N * N), first = new Int8Array(N * N), nights = [], rows = [];
    for (i = 0; i < N * N; i++) met.push([]);
    // a night whose games are drawn already (some may have been watched) stays as it is
    var kf = k0, sl = st.slate, fixed = null;
    if (sl && sl.key === st.season + ':regular:' + (k0 + 1) && Array.isArray(sl.games) && sl.games.length * 2 === R - 2 - R % 2) {
      var seen = {}; seen[me] = seen[opp[k0]] = 1; fixed = [];
      sl.games.forEach(function (gm) {
        var a = ids.indexOf(gm[0]), b = ids.indexOf(gm[1]); if (!fixed || a < 0 || b < 0 || a === b || seen[a] || seen[b]) { fixed = null; return; }
        seen[a] = seen[b] = 1; fixed.push(gm[2] ? a : b, gm[2] ? b : a);
      });
    }
    if (fixed) {
      for (i = 0; i < fixed.length; i += 2) { p = P(fixed[i], fixed[i + 1]); cnt[p]++; met[p].push(k0); lock[p] = 1; first[p] = fixed[i] < fixed[i + 1] ? 0 : 1; }
      rows[k0] = fixed; kf = k0 + 1;
    }
    // a first draft, night by night: everybody plays, and each team takes the opponent it is furthest behind on
    for (k = kf; k < n; k++) {
      var free = [], prog = (k - k0 + 1) / left;
      for (i = 0; i < N; i++) if (i !== me && i !== opp[k]) free.push(i);
      for (i = free.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); t = free[i]; free[i] = free[j]; free[j] = t; }
      for (i = 0; i + 1 < free.length; i += 2) {
        var bj = i + 1, bv = -1e9;
        for (j = i + 1; j < free.length; j++) { p = P(free[i], free[j]); var L0 = met[p], v = tgt[p] * prog - cnt[p] + rnd() * 0.3 - (L0.length && k - L0[L0.length - 1] < 6 ? 2 : 0); if (v > bv) { bv = v; bj = j; } }
        t = free[i + 1]; free[i + 1] = free[bj]; free[bj] = t;
        p = P(free[i], free[i + 1]); cnt[p]++; met[p].push(k);
      }
      nights.push(free);
    }
    // then two games of one night trade partners, over and over, while that brings the counts closer and the rematches apart
    // (3.7 games against a team of your conference is three or four, and either is as good: what a team has left over decides)
    var lo = new Int16Array(N * N), hi = new Int16Array(N * N); for (p = 0; p < N * N; p++) { lo[p] = Math.floor(tgt[p] + 1e-6); hi[p] = Math.ceil(tgt[p] - 1e-6); }
    var cost = function (q) {
      var d = cnt[q] < lo[q] ? lo[q] - cnt[q] : cnt[q] > hi[q] ? cnt[q] - hi[q] : 0, c = 10 * d * d, L = met[q], m = L.length, x, y, g;
      for (x = 0; x < m; x++) for (y = x + 1; y < m; y++) { g = L[x] - L[y]; if (g < 0) g = -g; if (g < 8) c += calGap(g); }
      return c;
    };
    var take = function (q, kk) { var L = met[q], x = L.indexOf(kk); L[x] = L[L.length - 1]; L.pop(); cnt[q]--; }, put = function (q, kk) { met[q].push(kk); cnt[q]++; };
    // two games of night kk (F) trade partners: what that costs, with the change made
    var trade = function (F, kk, g1, g2, flip) {
      var a = F[2 * g1], b = F[2 * g1 + 1], c = F[2 * g2 + (flip ? 1 : 0)], d = F[2 * g2 + (flip ? 0 : 1)], p1 = P(a, b), p2 = P(c, d), q1 = P(a, c), q2 = P(b, d);
      var was = cost(p1) + cost(p2) + cost(q1) + cost(q2);
      take(p1, kk); take(p2, kk); put(q1, kk); put(q2, kk);
      F[2 * g1 + 1] = c; F[2 * g2] = b; F[2 * g2 + 1] = d;
      return cost(p1) + cost(p2) + cost(q1) + cost(q2) - was;
    };
    var back = function (F, kk, g1, g2, flip) {   // (a, c) and (b, d) are (a, b) and (c, d) again
      var a = F[2 * g1], c = F[2 * g1 + 1], b = F[2 * g2], d = F[2 * g2 + 1];
      take(P(a, c), kk); take(P(b, d), kk); put(P(a, b), kk); put(P(c, d), kk);
      F[2 * g1 + 1] = b; F[2 * g2] = flip ? d : c; F[2 * g2 + 1] = flip ? c : d;
    };
    var G = nights.length ? nights[0].length >> 1 : 0, iters = G > 1 ? nights.length * G * CAL_ITERS : 0, heat = 0.7, F, ni, g1, g2, fl;
    for (var it = 0; it < iters; it++) {
      if (it % 512 === 0) heat = 0.7 * Math.pow(0.07, it / iters);
      ni = Math.floor(rnd() * nights.length); F = nights[ni]; g1 = Math.floor(rnd() * G); g2 = Math.floor(rnd() * (G - 1)); if (g2 >= g1) g2++; fl = rnd() < 0.5;
      var dl = trade(F, kf + ni, g1, g2, fl);
      if (dl > 0 && rnd() >= Math.exp(-dl / heat)) back(F, kf + ni, g1, g2, fl);
    }
    // what is still off (a pair one game over or under) is walked around the calendar until it meets its opposite number
    var where = function (F, x) { for (var z = 0; z < F.length; z++) if (F[z] === x) return z; return -1; };
    for (var step = 0, miss = 0; step < 900 && miss < 40 && G > 1; step++) {
      var bad = []; for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) { p = i * N + j; if (i !== me && j !== me && (cnt[p] < lo[p] || cnt[p] > hi[p]) && !(lock[p] && cnt[p] === 1)) bad.push(p); }
      if (!bad.length) break;
      var q = bad[Math.floor(rnd() * bad.length)], qa = Math.floor(q / N), qb = q % N, moves = [], low = 1e9;
      var tryIt = function (ni, g1, g2, fl) {
        var dl = trade(nights[ni], kf + ni, g1, g2, fl); back(nights[ni], kf + ni, g1, g2, fl);
        if (dl < low) low = dl; moves.push([dl, ni, g1, g2, fl]);
      };
      if (cnt[q] > hi[q]) met[q].forEach(function (kk) {
        if (kk < kf) return; var F = nights[kk - kf], g1 = where(F, qa) >> 1;
        for (var g2 = 0; g2 < G; g2++) if (g2 !== g1) { tryIt(kk - kf, g1, g2, false); tryIt(kk - kf, g1, g2, true); }
      });
      else for (ni = 0; ni < nights.length; ni++) {
        var za = where(nights[ni], qa), zb = where(nights[ni], qb); if (za < 0 || zb < 0 || za >> 1 === zb >> 1) continue;
        // a's game first, with a in front, so that a takes b
        F = nights[ni]; if (za % 2) { t = F[za]; F[za] = F[za - 1]; F[za - 1] = t; }
        tryIt(ni, za >> 1, zb >> 1, zb % 2 === 1);
      }
      // a trade that settles it is taken at once; else one that only moves it along (for no more than a rematch a little sooner)
      moves = moves.filter(function (m) { return m[0] <= (low < -5 ? low + 1e-9 : Math.min(4, low + 1.5)); });
      if (!moves.length) { miss++; continue; }
      var mv = moves[Math.floor(rnd() * moves.length)]; trade(nights[mv[1]], kf + mv[1], mv[2], mv[3], mv[4]);
    }
    // who hosts: the two take turns. The odd game of a series goes to whoever is short of home games, then is handed
    // down a chain of such series until everybody has half of his games at home
    var home = new Float64Array(N), half = new Float64Array(N), odd = [], even = [];
    for (k = k0; k < n; k++) { if (!oh[k]) home[opp[k]]++; half[opp[k]] += 0.5; }
    for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
      p = i * N + j; var m = cnt[p]; if (!m || i === me || j === me) continue;
      met[p].sort(function (x, y) { return x - y; });
      half[i] += m / 2; half[j] += m / 2; home[i] += m >> 1; home[j] += m >> 1;
      if (!lock[p]) first[p] = rnd() < 0.5 ? 0 : 1;
      if (m % 2) { if (lock[p]) home[first[p] ? j : i]++; else odd.push(p); } else if (!lock[p]) even.push(p);
    }
    for (i = odd.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); t = odd[i]; odd[i] = odd[j]; odd[j] = t; }
    odd.forEach(function (q) { var x = Math.floor(q / N), y = q % N, nx = half[x] - home[x], ny = half[y] - home[y]; first[q] = nx > ny || (nx === ny && rnd() < 0.5) ? 0 : 1; home[first[q] ? y : x]++; });
    var over = function (x) { return home[x] - half[x]; };
    for (var fix = 0; fix < 4 * N; fix++) {
      var s = -1; for (i = 0; i < N; i++) if (s < 0 || over(i) > over(s)) s = i;
      var from = {}, queue = [s], end = -1; from[s] = -1;
      while (queue.length && end < 0) {
        var u = queue.shift();
        for (i = 0; i < odd.length && end < 0; i++) {
          var q = odd[i], x = Math.floor(q / N), y = q % N, holder = first[q] ? y : x, other = first[q] ? x : y;
          if (holder !== u || from[other] !== undefined) continue;
          from[other] = q; if (over(s) - over(other) > 1) end = other; else queue.push(other);
        }
      }
      if (end < 0) break;
      for (var w = end; from[w] !== -1;) { var e = from[w], ex = Math.floor(e / N), ey = e % N, prev = first[e] ? ey : ex; first[e] = first[e] ? 0 : 1; home[prev]--; home[w]++; w = prev; }
    }
    // home stands and road trips: a series with an even number of games can swap its hosts if that shortens them
    var H = new Int8Array(N * n), paint = function (q) { var x = Math.floor(q / N), y = q % N, L = met[q]; for (var z = 0; z < L.length; z++) { var xh = (z % 2 === 0) === !first[q]; H[x * n + L[z]] = xh ? 1 : 0; H[y * n + L[z]] = xh ? 0 : 1; } };
    var runs = function (x) { var c = 0, run = 0, last = -1; for (var z = k0; z < n; z++) { var h = H[x * n + z]; if (h === 2) continue; if (h === last) run++; else { if (run > 3) c += (run - 3) * (run - 3); run = 1; last = h; } } return c + (run > 3 ? (run - 3) * (run - 3) : 0); };
    for (i = 0; i < N * n; i++) H[i] = 2;
    for (k = k0; k < n; k++) H[opp[k] * n + k] = oh[k] ? 0 : 1;
    for (p = 0; p < N * N; p++) if (cnt[p]) paint(p);
    for (var pass = 0; pass < 3; pass++) even.forEach(function (q) {
      var x = Math.floor(q / N), y = q % N, was = runs(x) + runs(y);
      first[q] = first[q] ? 0 : 1; paint(q);
      if (runs(x) + runs(y) >= was) { first[q] = first[q] ? 0 : 1; paint(q); }
    });
    // the nights, as the calendar keeps them: the home side first, the placeholder's team's game at the top
    for (k = k0; k < n; k++) cal.g[k] = oh[k] ? [me, opp[k]] : [opp[k], me];
    for (ni = 0; ni < nights.length; ni++) for (F = nights[ni], k = kf + ni, i = 0; i + 1 < F.length; i += 2) {
      var ta = F[i], tb = F[i + 1]; if (ta >= R || tb >= R) continue;
      if (H[ta * n + k] === 1) cal.g[k].push(ta, tb); else cal.g[k].push(tb, ta);
    }
    if (fixed) cal.g[k0] = cal.g[k0].concat(fixed);
    return cal;
  }
  // the calendar of the season being played (made, or made again from tonight on, when it does not fit the league any more)
  function cmCal(st) {
    if (!cmOn(st)) return null;
    var c = st.commish.cal, ok = c && c.s === st.season && Array.isArray(c.g) && Array.isArray(c.t);
    if (st.phase !== 'regular' || !st.schedule || !st.schedule.length) return ok ? c : null;
    var k = asPlayed(st), n = st.schedule.length, T = st.league.teams;
    if (ok) ok = c.n === n && c.t.length === T.length && T.every(function (t, i) { return c.t[i] === t.id; });
    if (ok && k < n) {
      var g = st.schedule[k], row = c.g[k], o = g.opp && g.opp.id ? g.opp.id : g.opp;
      if (!row || c.t[row[g.home ? 0 : 1]] !== st.player.teamId || c.t[row[g.home ? 1 : 0]] !== o) c = calBuild(st, k, c);
    } else if (!ok) c = calBuild(st, k, null);
    st.commish.cal = c;
    return c;
  }
  // a night that was played: its scores go on the calendar (and its games, if they were not the ones planned)
  function calNight(st, k, caps) {
    var c = st.commish && st.commish.cal; if (!c || c.s !== st.season || !caps || !caps.length) return;
    var out = [], sc = [];
    caps.forEach(function (x) {
      var h = c.t.indexOf(x.home ? x.a : x.b), a = c.t.indexOf(x.home ? x.b : x.a);
      out.push(h, a); sc.push(x.home ? x.sa : x.sb, x.home ? x.sb : x.sa);
    });
    c.g[k] = out; c.r[k] = sc;
  }
  // the day a night of the regular season is played: Tweeter's calendar (opening night is October 21, the last one in April)
  var CAL_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], CAL_WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function cmDate(st, week) {
    var n = regGames(st), d = new Date(Date.UTC(yearOf(st.season), 9, 21) + Math.round((week - 1) * (170 / Math.max(1, n - 1))) * 864e5);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay(), mon: CAL_MON[d.getUTCMonth()], day: CAL_WD[d.getUTCDay()] };
  }
  // every game two teams play each other this season, in order: { week, date, home, away, played, hs, as, tonight }.
  // `from` > 0: the calendar began that many nights into the season (a league from before v137), earlier games are not on it
  function cmMeet(st, aId, bId) {
    var c = cmCal(st), out = { ok: !!c, games: [], from: c ? c.from : 0, nights: c ? c.n : 0, next: st.phase === 'regular' ? asPlayed(st) : -1 };
    if (!c) return out;
    var a = c.t.indexOf(aId), b = c.t.indexOf(bId); if (a < 0 || b < 0 || a === b) return out;
    for (var k = 0; k < c.g.length; k++) {
      var row = c.g[k]; if (!row) continue;
      for (var i = 0; i < row.length; i += 2) if ((row[i] === a && row[i + 1] === b) || (row[i] === b && row[i + 1] === a)) {
        var r = c.r[k], done = !!r || k < out.next || out.next < 0;
        out.games.push({ week: k + 1, date: cmDate(st, k + 1), home: c.t[row[i]], away: c.t[row[i + 1]], played: done, hs: r ? r[i] : null, as: r ? r[i + 1] : null, tonight: !done && k === out.next });
      }
    }
    return out;
  }
  // one night of the league. Regular season: every team plays once (as many nights as the season has games). The All-Star weekend is a night
  // of its own at the break. Playoffs: one game of every matchup still going; a finished stage opens the next one.
  function cmNight(st, o) {
    if (!cmOn(st) || (st.broadcast && !st.broadcast.done)) return null;
    var sv = !(o && o.noSave);   // a long sim saves once at the end
    var out = { phase: st.phase, games: [], label: '' };
    if (st.phase === 'regular') {
      if (allStarDue(st)) {
        allStarSimAll(st);
        return st.commish.last;
      }
      var g = nextGame(st);
      if (!g) { if (o && o.autoEnd) endRegularSeason(st); sv && save(st); return out; }
      var me = myTeam(st), op = g.opp, F = FOMod();
      out.label = 'Night ' + g.week + ' of ' + st.schedule.length;
      st._cap = [];
      var slk = (weekSlate(st) || {}).key, w = st.commish.mine;   // tonight's other games (some may already be watched)
      var r = w && w.n === (st.commish.n || 0) ? (w.a === me.id ? { a: w.sa, b: w.sb, aWin: w.sa > w.sb } : { a: w.sb, b: w.sa, aWin: w.sb > w.sa }) : simGame(st, me, op, g.home);
      var wbox = w && w.n === (st.commish.n || 0) ? w.box : null; delete st.commish.mine;
      var gm = st.schedule[g.week - 1], e = curEntry(st);
      gm.played = true; gm.result = { us: r.a, them: r.b, win: r.aWin, myPts: 0, sat: true };
      if (r.aWin) { me.w++; op.l++; e.w++; } else { me.l++; op.w++; e.l++; }
      recordAIGame(st, me, op, r, g.home, false, wbox);
      simWeek(st, [me.id, op.id], slk);
      st.slate = null;
      out.games = st._cap; delete st._cap;
      calNight(st, g.week - 1, out.games);
      if (F && st.fo) { try { F.afterWeek(st, g.week); } catch (e1) { if (typeof console !== 'undefined') console.warn('trade deadline', e1); } }
      deskUpdate(st);
      if (seasonReady(st)) { if (o && o.autoEnd) endRegularSeason(st); out.regularDone = true; }
    } else if (st.phase === 'playoffs') {
      var pf = st.playoff; if (!pf || !pf.bracket) { sv && save(st); return out; }
      var round = pf.round, live = poList(pf).filter(function (m) { return m && !m.winner; });
      out.label = (PO_ROUNDS[round] || 'Playoffs');
      st._cap = [];
      var wd = st.commish.po && st.commish.po.n === (st.commish.n || 0) ? st.commish.po : null;   // games watched tonight already count
      live.forEach(function (m) { var k = m.a + ':' + m.b; if (wd && wd.done[k]) { if (wd.cap[k]) st._cap.push(wd.cap[k]); return; } poSimGame(st, m); });
      delete st.commish.po;
      out.games = st._cap; delete st._cap;
      if (poList(pf).every(function (m) { return !m || m.winner; })) {
        poAdvance(st);
        if (pf.round >= 5) {
          var c = team(st, pf.bracket.champion), f = pf.bracket.final, o = f ? team(st, f.winner === f.a ? f.b : f.a) : null;
          addNews(st, 'CHAMPIONS! The ' + teamName(c) + ' win the title' + (o ? ', ' + Math.max(f.wa, f.wb) + '-' + Math.min(f.wa, f.wb) + ' over the ' + o.name : ''));
          out.champion = c.id;
          finalizeSeason(st, 'Season over');
        } else if (pf.round !== round || pf.pis === 2) {
          out.stage = PO_ROUNDS[pf.round];
          if (pf.round !== round) addNews(st, PO_ROUNDS[pf.round].toUpperCase() + ': ' + poList(pf).map(function (m) { return team(st, m.a).abbr + ' vs ' + team(st, m.b).abbr; }).join(', '));
        }
      }
    }
    if (out.games.length) st.commish.n = (st.commish.n || 0) + 1;   // nights played: the UI's progress counter
    st.commish.last = out;
    sv && save(st);
    return out;
  }
  // tonight's games (the off day's SCHEDULE, for the commissioner): home, away, odds, and a final once it is played.
  // idx: a slate index, 'm' (the placeholder's team's game) or 'p<i>' (a playoff matchup)
  function cmTonight(st) {
    if (!cmOn(st) || (st.broadcast && !st.broadcast.done) || allStarDue(st)) return [];
    var out = [], n = st.commish.n || 0, odds = function (h, a) { try { return simOdds(st, h, a, true); } catch (e) { return 0.5; } };
    var push = function (idx, hId, aId, done, hs, as) { var h = team(st, hId), a = team(st, aId); if (h && a) out.push({ idx: idx, home: h, away: a, odds: odds(h, a), done: !!done, res: done ? { home: hs, away: as } : null }); };
    if (st.phase === 'regular') {
      var g = nextGame(st); if (!g) return out;
      var me = myTeam(st), w = st.commish.mine && st.commish.mine.n === n ? st.commish.mine : null;
      if (w) push('m', w.a, w.b, true, w.sa, w.sb); else push('m', g.home ? me.id : g.opp.id, g.home ? g.opp.id : me.id, false);
      var sl = weekSlate(st);
      (sl && sl.games || []).forEach(function (gm, i) {
        var hId = gm[2] ? gm[0] : gm[1], aId = gm[2] ? gm[1] : gm[0], c = gm[4];
        push(i, hId, aId, gm[3], c ? (gm[2] ? c.sa : c.sb) : 0, c ? (gm[2] ? c.sb : c.sa) : 0);
      });
    } else if (st.phase === 'playoffs' && st.playoff && st.playoff.bracket) {
      var wd = st.commish.po && st.commish.po.n === n ? st.commish.po : { done: {}, res: {} };
      poList(st.playoff).forEach(function (m, i) {
        if (!m || m.winner && !wd.done[m.a + ':' + m.b]) return;
        var aH = poHomeA(m), k = m.a + ':' + m.b, r = wd.res[k];
        if (wd.done[k]) push('p' + i, r.h, r.v, true, r.hs, r.vs); else push('p' + i, aH ? m.a : m.b, aH ? m.b : m.a, false);
      });
    }
    return out;
  }
  // a game the commissioner watched: the score he saw is the real result
  function cmWatched(st, idx, homeScore, awayScore, box) {
    var gs = cmTonight(st), x = gs.filter(function (q) { return String(q.idx) === String(idx); })[0];
    if (!x || x.done) return false;
    homeScore = Math.round(+homeScore) || 0; awayScore = Math.round(+awayScore) || 0;
    if (homeScore === awayScore) homeScore++;
    var n = st.commish.n || 0;
    if (idx === 'm') st.commish.mine = { n: n, a: x.home.id, b: x.away.id, sa: homeScore, sb: awayScore, box: box || undefined };
    else if (String(idx).charAt(0) === 'p') {
      var m = poList(st.playoff)[+String(idx).slice(1)]; if (!m || m.winner) return false;
      var aH = poHomeA(m), A = team(st, m.a), B = team(st, m.b), aIsHome = x.home.id === m.a;
      var r = { a: aIsHome ? homeScore : awayScore, b: aIsHome ? awayScore : homeScore }; r.aWin = r.a > r.b;
      var keep = st._cap; st._cap = [];
      recordAIGame(st, A, B, r, aH, true, box);
      poAddGame(m, r.a, r.b, aH);
      var po = st.commish.po && st.commish.po.n === n ? st.commish.po : (st.commish.po = { n: n, done: {}, res: {}, cap: {} });
      var k = m.a + ':' + m.b; po.done[k] = 1; po.res[k] = { h: x.home.id, v: x.away.id, hs: homeScore, vs: awayScore }; po.cap[k] = st._cap[0] || null;
      st._cap = keep; if (!keep) delete st._cap;
    } else {
      var gm = (weekSlate(st) || {}).games[+idx]; if (!gm) return false;
      playSlateGame(st, +idx, gm[2] ? { a: homeScore, b: awayScore } : { a: awayScore, b: homeScore }, box);
    }
    save(st);
    return true;
  }
  // the summer: aging, retirements, the draft (with the commissioner's prospects), free agency, trades, then a new season
  function cmOffseason(st) {
    if (!cmOn(st) || st.phase !== 'offseason') return st;
    if (st.fo) st.fo.pool = (st.fo.pool || []).filter(function (p) {   // free agents get older too; nobody waits past 38
      p.age = (p.age || 25) + 1; if (LooksMod()) LooksMod().year(p, false);
      if (p.age < Math.max(38, p.declSet ? p.declSet + 1 : 0)) return true;
      leaveLeague(st, p, null, 'retired'); return false;
    });
    startNextSeason(st);
    st.player.energy = 100;
    st.commish.last = null;
    save(st);
    return st;
  }
  // where a player is: on a team, in free agency (st.fo.pool) or in next draft's class (st.fo.adds)
  function cmFind(st, id) {
    var ts = st.league.teams;
    for (var i = 0; i < ts.length; i++) for (var j = 0; j < ts[i].roster.length; j++) if (ts[i].roster[j].id === id) return { p: ts[i].roster[j], t: ts[i], where: 'team' };
    var F = st.fo || {}, k;
    for (k = 0; k < (F.pool || []).length; k++) if (F.pool[k].id === id) return { p: F.pool[k], t: null, where: 'fa' };
    for (k = 0; k < (F.adds || []).length; k++) if (F.adds[k].id === id) return { p: F.adds[k], t: null, where: 'draft' };
    return null;
  }
  function cmList(st, where) {
    var out = [], F = st.fo || {};
    if (!where || where === 'team') st.league.teams.forEach(function (t) { t.roster.forEach(function (p) { out.push({ p: p, t: t, where: 'team' }); }); });
    if (!where || where === 'fa') (F.pool || []).forEach(function (p) { out.push({ p: p, t: null, where: 'fa' }); });
    if (!where || where === 'draft') (F.adds || []).forEach(function (p) { out.push({ p: p, t: null, where: 'draft' }); });
    return out.sort(function (a, b) { return b.p.ovr - a.p.ovr; });
  }
  function cmTouch(st, p, t) {
    setOvr(p, ovrFor(p.attrs, p.pos));
    if (p.pot && p.pot < skill(p)) p.pot = skill(p);
    setArch(p, p.pos, null);
    if (t) refreshTeam(t);
    var F = FOMod(); if (F && F._ctxBump) F._ctxBump();
  }
  // set the OVR: the ratings move the way the player's development would (his shape kept); past what his body allows,
  // every rating is pushed together until it gets there
  function cmSetOvr(p, tgt) {
    tgt = clamp(Math.round(tgt), 40, 99);
    developAttrs(p.attrs, p.look, p.pos, tgt, p.age, p.origin);
    var guard = 0;
    while (ovrFor(p.attrs, p.pos) < tgt && guard++ < 80) ATTR_KEYS.forEach(function (k) { if (p.attrs[k] < ATTR_MAX) p.attrs[k]++; });
    while (ovrFor(p.attrs, p.pos) > tgt && guard++ < 160) ATTR_KEYS.forEach(function (k) { if (p.attrs[k] > ATTR_MIN) p.attrs[k]--; });
    if (p.peak) delete p.peak;   // the old projection no longer applies
  }
  // Apply roster-specific edits after placement so the old team keeps its numbers.
  function cmAssignment(st, p, t, ch) {
    if (ch.number != null) {
      var n = clamp(Math.round(+ch.number) || 0, 0, 99);
      if (t) t.roster.forEach(function (q) { if (q !== p && q.number === n) { q.number = p.number; } });
      p.number = n;
    }
    var F = FOMod();
    if (!t || !F || (ch.salary == null && ch.years == null)) return;
    var left = F.yearsLeft(st, p.ct);
    var years = ch.years == null ? left || 1 : clamp(Math.round(+ch.years), 1, 5);
    var salary = ch.salary == null ? (left ? p.ct.amt : F.marketValue(st, p, years)) : clamp(Math.round(+ch.salary / 50) * 50, F.MIN_SAL, F.MAX_10);
    if (left) { p.ct.amt = salary; p.ct.end = F.curS(st) + years - 1; }
    else F._setContract(st, p, t.id, salary, years);
  }
  var CM_DECL = [20, 45];   // the regression ages a commissioner can choose
  // Creation and editing use the same rules. Explicit ratings win over generated values.
  function cmConfigure(st, p, t, ch, creating) {
    var TL = ToolsMod(), lv = function () { return p.pot || skill(p); }, l0 = (setTools(p), lv()), a0 = p.age, th = p.ath, tq = p.iq;
    if (ch.name != null && String(ch.name).trim()) {
      var nm = String(ch.name).trim().replace(/\s+/g, ' ').slice(0, 24), parts = nm.split(' ');
      p.name = nm; p.first = parts[0]; p.last = parts.length > 1 ? parts.slice(1).join(' ') : nm;
      try { claimName(st, nm); } catch (e) { /* ignore */ }
    }
    if (ch.age != null) {
      p.age = clamp(Math.round(+ch.age) || p.age, 17, 45);
      if (p.declAt > p.age) delete p.declAt;   // younger again: his decline is ahead of him, not behind him
      if (p.primeAt > p.age) delete p.primeAt;
    }
    if (ch.declAge === null) delete p.declSet;
    else if (ch.declAge != null && isFinite(+ch.declAge)) p.declSet = clamp(Math.round(+ch.declAge), CM_DECL[0], CM_DECL[1]);
    if (ch.age != null) declining(st, p, p.age);
    if (ch.pos && POSITIONS.indexOf(ch.pos) >= 0) p.pos = ch.pos;
    if (!ch.dest) cmAssignment(st, p, t, ch);
    if (ch.height != null) {
      var h = clamp(Math.round(+ch.height) || p.look.heightIn, HEIGHT_MIN, HEIGHT_MAX), d = h - p.look.heightIn;
      p.look.heightIn = h; p.look.wingspanIn = clamp((p.look.wingspanIn || h + APE_DEF) + d, h + APE_MIN, h + APE_MAX);
    }
    if (ch.weight != null) p.look.weightLb = clamp(Math.round(+ch.weight) || p.look.weightLb, WEIGHT_MIN, WEIGHT_MAX);
    var l = p.look, O = OriginMod(), T = TendMod();
    if (ch.wingspan != null) l.wingspanIn = clamp(Math.round(+ch.wingspan), l.heightIn + APE_MIN, l.heightIn + APE_MAX);
    if (ch.nickname != null) { p.nickname = String(ch.nickname).trim().slice(0, 24) || null; delete p.nickWhy; delete p.nickSrc; }
    if (ch.skin != null) l.skin = clamp(Math.round(+ch.skin), 0, 5);
    if (ch.beard != null) { l.beard = !!+ch.beard; l.fh = l.beard ? 'full' : 'none'; }
    ['hairColor', 'shoes', 'headband'].forEach(function (k) {
      if (/^#[0-9a-f]{6}$/i.test(ch[k])) l[k] = ch[k];
    });
    if (ch.headband === 'none') l.headband = null;
    var LK = LooksMod();
    if (LK) {
      LK.restyle(l, ch);
      if (!creating && ['hair', 'fh', 'hairColor', 'headband', 'gear', 'tat', 'hbs'].some(function (k) { return ch[k] != null; })) l.own = 1;   // his look is the commissioner's now: only his age shows by itself
      LK.aged(p);
    }
    function physical(k, key) {
      if (ch[k] === null) delete l[key];
      else if (ch[k] != null && isFinite(+ch[k])) l[key] = clamp(Math.round(+ch[k]), 25, 99);
    }
    physical('speed', 'cmSpeed');
    physical('strength', 'cmStrength');
    if (!p.traits) p.traits = {};
    if (O && ch.origin && O.BY_ID[ch.origin] && ch.origin !== p.origin) {
      TRAIT_KEYS.forEach(function (k) {
        p.traits[k] = clamp(trait(p, k) - O.traitMod(p.origin || 'normal', k) + O.traitMod(ch.origin, k), TRAIT_MIN, TRAIT_MAX);
      });
      p.origin = ch.origin;
    }
    if (ch.traits) TRAIT_KEYS.forEach(function (k) {
      if (ch.traits[k] != null) p.traits[k] = clamp(Math.round(+ch.traits[k]), TRAIT_MIN, TRAIT_MAX);
    });
    if (T && ch.tendOv) {
      p.tendOv = p.tendOv || {};
      T.KEYS.forEach(function (k) {
        var v = ch.tendOv[k.id];
        if (v === null) delete p.tendOv[k.id];
        else if (v != null && isFinite(+v)) p.tendOv[k.id] = clamp(Math.round(+v), 0, 100);
      });
      if (!Object.keys(p.tendOv).length) delete p.tendOv;
    }
    var BM = BadgeMod();
    if (BM && ch.bdOv) {   // v119: badges set by hand (0 none .. 4 Hall of Fame; the gene 0 or 1). null: back to what his ratings say
      p.bdOv = p.bdOv || {};
      BM.LIST.forEach(function (b) {
        var v = ch.bdOv[b.id];
        if (v === null || v === '') delete p.bdOv[b.id];
        else if (v != null && isFinite(+v)) p.bdOv[b.id] = clamp(Math.round(+v), 0, b.gene ? 1 : 4);
      });
      if (!Object.keys(p.bdOv).length) delete p.bdOv;
    }
    if (ch.ovr != null && +ch.ovr !== p.ovr) cmSetOvr(p, +ch.ovr - ImpactMod().bonus(p.itg));   // v138: the overall he asked for, Intangibles included
    if (ch.attrs) ATTR_KEYS.forEach(function (k) { if (ch.attrs[k] != null) p.attrs[k] = clamp(Math.round(+ch.attrs[k]) || ATTR_MIN, ATTR_MIN, ATTR_MAX); });
    if (ch.attrs) delete p.peak;
    if (ch.cmCaps || p.cmCaps) {
      var caps = p.cmCaps || {};
      ATTR_KEYS.forEach(function (k) {
        var v = ch.cmCaps && ch.cmCaps[k];
        if (v === null) delete caps[k];
        else if (v != null && isFinite(+v)) {
          caps[k] = clamp(Math.round(+v), ATTR_MIN, ATTR_MAX);
          // A random starting roll must fit the requested ceiling. Explicit ratings take priority.
          if (creating && (!ch.attrs || ch.attrs[k] == null)) p.attrs[k] = Math.min(p.attrs[k], caps[k]);
        }
        if (caps[k] != null) caps[k] = Math.max(p.attrs[k], caps[k]);
      });
      if (Object.keys(caps).length) p.cmCaps = caps;
      else delete p.cmCaps;
    }
    if (ch.pot === null || (ch.pot != null && +ch.pot !== p.pot)) delete p.peak;
    if (ch.pot === null || (ch.pot != null && +ch.pot !== p.pot)) delete p.potB;
    if (ch.pot === null) { delete p.pot; delete p.potX; }
    cmTouch(st, p, t);
    if (ch.pot != null) {
      if (+ch.pot !== p.pot) p.potSet = 1;   // v155: his word, not the scouts'
      p.pot = clamp(Math.round(+ch.pot) || skill(p), skill(p), 99);
      if (p.potX == null) p.potX = 0;
    }
    // v107: a much better (or older) player than he was carries the traits that go with it, unless they were set by hand
    if (creating) { delete p.ath; delete p.iq; setTools(p); }
    else { p.ath = clamp(Math.round(th + TL.athPar(lv()) - TL.athPar(l0)), 25, 99); p.iq = clamp(Math.round(tq + TL.iqPar(lv(), p.age) - TL.iqPar(l0, a0)), 25, 99); }
    ['ath', 'iq'].forEach(function (k) { if (ch[k] != null && isFinite(+ch[k])) p[k] = clamp(Math.round(+ch[k]), 25, 99); });
    if (ch.loyalty != null && isFinite(+ch.loyalty)) LoyMod().set(p, ch.loyalty);   // v117
  }
  function cmEdit(st, id, ch) {
    var hit = cmFind(st, id); if (!hit || !ch) return null;
    var p = hit.p;
    cmConfigure(st, p, hit.t, ch);
    refreshSuperstars(st, false);
    save(st);
    return p;
  }
  // move a player: dest = a team id, 'fa' (free agency) or 'draft' (next draft's class)
  function cmPlace(st, id, dest, edits) {
    var hit = typeof id === 'object' ? { p: id, t: null, where: null } : cmFind(st, id); if (!hit) return { ok: false, why: 'Player not found' };
    var p = hit.p, F = FOMod(), fo = st.fo, S = F ? F.curS(st) : st.season, to = dest !== 'fa' && dest !== 'draft' ? team(st, dest) : null;
    if (dest !== 'fa' && dest !== 'draft' && !to) return { ok: false, why: 'No such team' };
    if (hit.where === 'team' && hit.t === to) return { ok: true, p: p };
    if (hit.where === 'team' && st.phase !== 'offseason' && hit.t.roster.length <= 8) return { ok: false, why: 'The ' + hit.t.name + ' need at least 8 players during the season' };
    // take him out of where he is
    if (hit.where === 'team') {
      splitSeason(st, p);
      if (F) F._removeFromTeam(st, hit.t, p); else { hit.t.roster.splice(hit.t.roster.indexOf(p), 1); refreshTeam(hit.t); }
      p._from = hit.t.id;
    } else if (hit.where === 'fa') fo.pool.splice(fo.pool.indexOf(p), 1);
    else if (hit.where === 'draft') fo.adds.splice(fo.adds.indexOf(p), 1);
    if (to) {
      if (F) F._addToTeam(st, to, p); else { to.roster.push(p); fitNumber(st, to, p); refreshTeam(to); }
      delete p.undrafted;
      if (F) {
        var yrs = p.age >= 33 ? 1 : p.age >= 29 ? 2 : 3, amt = p.ct && p.ct.end >= S ? p.ct.amt : F.marketValue(st, p, yrs);
        F._setContract(st, p, to.id, amt, p.ct && p.ct.end >= S ? Math.max(1, p.ct.end - S + 1) : yrs);
      }
      if (p.exp == null) p.exp = clamp((p.age || 22) - 21, 0, 15);
      addNews(st, 'COMMISSIONER: ' + p.name + ' (' + p.pos + ', ' + p.ovr + ' OVR) joins the ' + teamName(to));
    } else if (dest === 'fa') {
      p.ct = null; p._cm = 1; fo.pool.push(p);
      if (p.exp == null) p.exp = clamp((p.age || 22) - 21, 0, 15);
    } else {
      p.ct = null; p._cm = 1; p.exp = 0; delete p.draft;
      if (!p.pot) { p.pot = clamp(skill(p) + Math.max(0, 24 - (p.age || 22)) * 3, skill(p), 99); p.potX = 0; }
      fo.adds = fo.adds || []; fo.adds.push(p);
    }
    if (edits) cmAssignment(st, p, to, edits);
    if (F && F._ctxBump) F._ctxBump();
    refreshSuperstars(st, false);
    save(st);
    return { ok: true, p: p };
  }
  // a new player. o: { name, pos, age, ovr, pot, height, dest }
  function cmCreate(st, o) {
    o = o || {};
    var pos = POSITIONS.indexOf(o.pos) >= 0 ? o.pos : pick(st, POSITIONS), dest = o.dest || 'fa';
    var age = clamp(Math.round(+o.age) || (dest === 'draft' ? 19 : 24), 17, 45), ovr0 = clamp(Math.round(+o.ovr) || 70, 40, 99);
    var pot = o.pot != null && +o.pot > ovr0 ? clamp(Math.round(+o.pot), ovr0, 99) : null;
    var sn = {}; st.league.teams.forEach(function (t) { t.roster.forEach(function (q) { sn[q.last] = 1; }); });
    var p = pot ? genProspect(st, pos, ovr0, age, pot) : genPlayer(st, { pos: pos, ovr: ovr0, age: age }, sn);
    p.age = age;
    p.exp = dest === 'draft' ? 0 : clamp(age - 21, 0, 15);
    p._cm = 1;
    if (o.name && String(o.name).trim()) p.nickname = null;
    cmConfigure(st, p, null, Object.assign({}, o, { ovr: ovr0, pot: pot, dest: dest }), true);
    claimName(st, p.name);
    var r = cmPlace(st, p, dest, o);
    return r.ok ? p : null;
  }
  // gone from the league for good (he retires: kept in the history and judged for the Hall of Fame like anyone)
  function cmRetire(st, id) {
    var hit = cmFind(st, id); if (!hit) return false;
    if (hit.where === 'team' && st.phase !== 'offseason' && hit.t.roster.length <= 8) return false;
    var F = FOMod();
    if (hit.where === 'team') { splitSeason(st, hit.p); if (F) F._removeFromTeam(st, hit.t, hit.p); else hit.t.roster.splice(hit.t.roster.indexOf(hit.p), 1); refreshTeam(hit.t); }
    else if (hit.where === 'fa') st.fo.pool.splice(st.fo.pool.indexOf(hit.p), 1);
    else st.fo.adds.splice(st.fo.adds.indexOf(hit.p), 1);
    if (hit.where !== 'draft') leaveLeague(st, hit.p, hit.t, 'retired');
    addNews(st, 'COMMISSIONER: ' + hit.p.name + ' retires');
    refreshSuperstars(st, false);
    save(st);
    return true;
  }
  function cmStatus(st) {
    if (!cmOn(st)) return null;
    var played = (st.schedule || []).filter(function (g) { return g.played; }).length, n = (st.schedule || []).length;
    return { season: st.season, year: yearOf(st.season), phase: st.phase, night: played, nights: n, allStarDue: allStarDue(st), allStarAt: asBreakAt(st),
      round: st.playoff && st.playoff.fmt ? st.playoff.round : null, roundName: st.playoff && st.playoff.fmt ? PO_ROUNDS[st.playoff.round] || 'Over' : null,
      deadline: (FOMod() && st.fo) ? FOMod().deadlineWeek(st) : null, last: st.commish.last, n: st.commish.n || 0, fa: ((st.fo && st.fo.pool) || []).length, adds: ((st.fo && st.fo.adds) || []).length };
  }

  var Sim = {
    ATTR_KEYS: ATTR_KEYS, ATTR_LABELS: ATTR_LABELS, ATTR_GROUPS: ATTR_GROUPS, POSITIONS: POSITIONS, HAIRS: LooksMod() ? Object.keys(LooksMod().CUTS) : HAIRS, HAIR_COLORS: HAIR_COLORS,
    ARCHETYPES: ARCH_DEFS.map(function (a) {
      var o = { id: a.id, names: a.names.slice(), name: a.names[1], desc: a.descs[1], basicDesc: a.descs[0] || null,
        keys: a.special === 'swiss' ? a.keyList.slice() : a.core.slice(), minor: a.keyList.filter(function (k) { return a.core.indexOf(k) < 0 && a.special !== 'swiss'; }),
        adj: a.adj || null };
      if (a.body) o.body = a.body;
      o.tierRule = tierRuleText(a);
      return o;
    }),
    ARCH_MODIFIERS: ARCH_MODIFIERS, ARCH_TIERS: { full: TIER2, elite: TIER3 }, ARCH_RULES: { comboSlack: COMBO_SLACK, swissN: SWISS_N },
    COACH_STYLES: COACH_STYLES.map(function (c) { return { id: c.id, name: c.name, desc: c.desc }; }),
    SHOP: SHOP, SAVE_KEY: SAVE_KEY, REG_GAMES: REG_GAMES, RULES: { games: RULE_GAMES, qlen: RULE_QLEN, play: RULE_PLAY }, rules: rules, setRules: setRules, seasonGames: seasonGames, regGames: regGames, seasonPace: seasonPace, payShare: payShare, xpAmt: xpAmt,
    HEIGHT_MIN: HEIGHT_MIN, HEIGHT_MAX: HEIGHT_MAX, WEIGHT_MIN: WEIGHT_MIN, WEIGHT_MAX: WEIGHT_MAX,
    newCareer: newCareer, load: load, save: save, reset: reset, ovr: ovr, skill: skill, mySkill: mySkill, eyeOvr: eyeOvr, myEye: myEye, intangibles: intangibles, level: level, upgradeCost: upgradeCost,
    upgrade: upgrade, myTeam: myTeam, team: team, nextGame: nextGame, standings: standings, train: train,
    restDay: restDay, buy: buy, startGame: startGame, seasonOver: seasonOver, seasonSummary: seasonSummary,
    mvpLadder: mvpLadder, mvpBoard: mvpBoard, seasonReady: seasonReady, endRegularSeason: endRegularSeason, releasePlayoffs: releasePlayoffs,
    offers: offers, signOffer: signOffer, startNextSeason: startNextSeason,
    archetypeOf: archetypeOf, potentialOf: potentialOf, exhibition: exhibition, simRestOfGame: simRestOfGame, setMyTend: setMyTend, attrCap: attrCap, previewAttrs: previewAttrs, teamRoster: teamRoster, leagueLeaders: leagueLeaders,
    // extras (not in contract, optional for UI)
    kit: kit, timingFor: timingFor, GameSession: GameSession, ovrFor: ovrFor, jobsOf: jobsOf, roundOut: roundOut, shapeOvr: shapeOvr, physicals: physicals, buildOf: buildOf, weightForBuild: weightForBuild, fmtHeight: fmtHeight, fmtWeight: fmtWeight,
    findPlayer: findPlayer, groupOf: groupOf, capFor: capFor,
    // coaching brain: roster-driven offensive identity for a team (null if coach.js is missing)
    teamIdentity: teamIdentity, teamRotation: teamRotation,
    // contract v7: nicknames, All-Stars, titles, franchise legends
    // v65 All-Star weekend
    allStarDue: allStarDue, allStarView: allStarView, allStarContestField: allStarContestField, allStarContestDone: allStarContestDone, allStarContestSim: allStarContestSim,
    allStarGame: allStarGame, allStarGameDone: allStarGameDone, allStarGameSim: allStarGameSim, allStarSimAll: allStarSimAll, allStarBreakAt: asBreakAt,
    bookTeams: histCall('teams'), bookCoaches: histCall('coaches'), bookSeasons: histCall('seasons'), seasonStories: function (st, n) { var M = StoriesMod(); return M && st && st.league ? M.of(st, n) : []; }, bookRecords: histCall('records'), bookNumbers: histCall('numbers'), bookTeam: histCall('teamPage'), coachVote: histCall('coachVote'), bookStandings: histCall('standings'), bookRoster: histCall('roster'), bookBracket: histCall('bracket'),   // v159, v160, v167
    teamHistory: teamHistory, leagueHistory: leagueHistory, findRetired: findRetired, leaveLeague: leaveLeague, hallView: hallView, nickWhy: nickWhy, myHonors: myHonors, LEGEND_RULE: LEGEND_RULE, ALL_STARS: ALL_STARS,
    _checkLegends: checkLegends, _recordHistory: recordHistory,
    // contract v5: wingspan + body model
    bodyEffects: bodyEffects, apeIndex: apeIndex, fmtApe: fmtApe, wingspanRange: wsRange, WINGSPAN: { def: APE_DEF, min: APE_MIN, max: APE_MAX, lo: WS_MIN, hi: WS_MAX },
    BODY_FX: BODY_FX, POS_ROLE: POS_ROLE,
    // contract v4: build your player, attribute budget
    CREATE_POOL: CREATE_POOL, TOTAL_MAX: TOTAL_MAX, ATTR_MIN: ATTR_MIN, ATTR_MAX: ATTR_MAX,
    CREATE_CAP_RANGE: [CREATE_CAP_MIN, CREATE_CAP_MAX], CAP_RANGE: [CAP_MIN, 99],
    createBase: createBase, createCap: createCap, createRules: createRules,
    // v16: the 2K-style builder
    BUILD: { model: BUILD_MODEL, budget: BUILD_BUDGET, min: BUILD_MIN, costTo: COST_TO.slice(), costs: { base: 1, established: COST_EST, elite: COST_ELITE, establishedAt: TIER2, eliteAt: TIER3 } },
    buildCap: buildCap, buildCaps: buildCaps, buildEffects: buildEffects, buildCost: buildCost, pointCost: pointCost, buildOvr: buildOvr, buildMeter: buildMeter,
    buildStart: buildStart, buildArch: buildArch, completeBuild: completeBuild, growBuild: growBuild, hasBuild: hasBuild, careerOrigin: careerOrigin, draftNight: draftNight, ordinal: ordinal, autoBuild: autoBuild, validateBuild: validateBuild, totalAttrs: totalAttrs,
    OVR_FORMULA: 'u = 25 + (rating - 25) x position fit (0.77-1); sort u best to worst; weighted average with rank weights ' +
      OVR_RANK_W.join('/') + '; above 60 stretched by +' + Math.round(OVR_STRETCH * 100) + '% of (core - 60).',
    _genPlayer: genPlayer, _FLAVORS: FLAVORS,
    // contract v8: origins + intangibles (Composure, Hustle, Compassion)
    TRAIT_KEYS: TRAIT_KEYS, capWithOrigin: capWithOrigin, setMyOrigin: setMyOrigin, originView: originView, traitGrade: traitGrade,
    trait: trait, makeTraits: makeTraits,
    // contract v9: box scores, season + career stats
    STAT_KEYS: STAT_KEYS, playerStats: playerStats, sketchLines: sketchLines, boxScore: boxScore, statLeaders: statLeaders, yearOf: yearOf, HIST_TOP: HIST_TOP,
    // v21 (Dynamite): the night's slate, fixed ahead of time, and a few read-only helpers for the studio show
    weekSlate: weekSlate, playSlateGame: playSlateGame,
    // v64: NBA playoffs: conferences, the play-in, best-of-7 series
    CONFS: CONFS, confOf: confOf, confStandings: confStandings, playoffView: playoffView, PO_ROUNDS: PO_ROUNDS, addXP: gainXP, addNews: addNews, simGameOdds: simOdds, simOdds: simOdds, toolsView: toolsView, myTools: myTools, trueTop: trueTop, _gameBox: gameBox, _simGame: simGame, _gameEdge: gameEdge, _agePlayer: agePlayer, seasonAvg: seasonAvg, rebPer36: rebPer36, blkPer36: blkPer36, teamName: teamName, sur: sur, lineAvg: avgOf, lineTot: totOf, superCut: superCut,
    // v24: contracts, the cap and aprons, GMs, coach + GM relationships (null without frontoffice.js)
    FO: FOMod(), foOpen: foOpen, foView: foCall('offseasonView'), foAct: foCall('myAct', true), foLottery: foCall('lotteryView'), foLotterySeen: foCall('lotterySeen', true), foNotices: foCall('takeNotices', true),
    extView: foCall('extensionView'), extAct: foCall('extensionAct', true), requestTrade: foCall('requestTrade', true),
    loyaltyView: foCall('loyaltyView'), financeView: foCall('financeView'), gmView: foCall('gmView'), relView: foCall('relView'), myContract: foCall('myContractView'),
    foMoves: foCall('movesView'), leagueFinance: foCall('leagueFinance'), playerContract: foCall('playerContract'), myRole: myRole,
    // v66 commissioner mode
    OVR_MODEL: OVR_MODEL,
    declineOdds: declineOdds, declining: declining, declineAge: declineAge, CM_DECL: CM_DECL, driveOf: driveOf, heart: heart, HEART: HEART, finalsMVP: finalsMVP, AWARD_VOTE: AWARD_VOTE,
    CM_KEY: CM_KEY, cmNew: cmNew, cmTonight: cmTonight, cmCal: cmCal, cmMeet: cmMeet, cmDate: cmDate, cmWatched: cmWatched, cmLoad: cmLoad, cmReset: cmReset, cmNight: cmNight, cmOffseason: cmOffseason, cmFind: cmFind, cmList: cmList,
    cmEdit: cmEdit, cmPlace: cmPlace, cmCreate: cmCreate, cmRetire: cmRetire, cmStatus: cmStatus, cmSetOvr: cmSetOvr, refreshSuperstars: refreshSuperstars
  };
  if (typeof window !== 'undefined') window.HR.Sim = Sim;
  if (typeof module !== 'undefined' && module.exports) module.exports = Sim;
})();
