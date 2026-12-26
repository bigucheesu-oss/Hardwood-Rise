// Hardwood Rise — v31 HR.Endorse (Shine): endorsements, sponsorships and shoe deals.
// Every team already has a market size (frontoffice.js makeFinance: 6 big, 18 mid, 6 small markets). Each city gets that
// many endorsement companies: big 7, mid 5, small 3, counting the market's shoe brand (SWISH in the big markets, THE VEST in
// the mid-size ones, BOXI'S in the small ones). Popularity is the game's own: fans (st.player.fans, the same number Tweeter
// shows as followers), fame, honors, form and public image (Tweeter haters). Nothing here adds a second fan count.
// Plain JS, no DOM: also require()-able in Node. endorseui.js draws it. Built from endorse-src/ (sh endorse-src/build.sh).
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

  // ------------------------------------------------------------------ tuning (all in one place, so it can be balanced)
  var CONFIG = {
    SHOE_CHANCE: 0.40,      // after a game, once you're past a shoe brand's fan line
    MIN_GAMES: 5,           // nobody calls before you've played this many career games
    // fans a shoe brand wants before it knocks. "home": the brand of your team's market; "away": a brand from another market
    // has to hear about you from further off. Boxi's watches the small gyms first, Swish waits for the spotlight.
    // v31.1 (Shine): fans needed by your team's market, and the public image each brand insists on (Swish doesn't care)
    SHOE_FANS: { boxis: { big: 2000000, mid: 2000000, small: 2000000 }, vest: { big: 5000000, mid: 5000000, small: 6000000 }, swish: { big: 10000000, mid: 12000000, small: 14000000 } },
    SHOE_IMAGE: { boxis: 72, vest: 58, swish: 0 },
    SHOE_GAP: 4,            // games between any two shoe approaches
    PENDING_MAX: 3,         // an approach that is never shown (simmed games) becomes an offer left with your agent
    LOCAL_CHANCE: 0.12,     // after a game, when no shoe brand knocked
    LOCAL_GAP: 3,
    LOCAL_MIN_FANS: 30000,
    MAX_LOCAL: 4,           // local deals at once
    PAY_RATE: 1.4,          // (before v35: coins a game per $1M a year; deals now pay real dollars, held until payday)
    SIG_CHANCE: 0.25,       // after a game, once a signature shoe is earned
    SIG_BUZZ: 70,
    PROMO_GAP: 6,
    PROMO_CHANCE: 0.3
  };

  // ------------------------------------------------------------------ the shoe brands (add one here and it is in the game)
  // tier: the market it calls home. style: how it negotiates. first/ceil: opening offer and walk-away as a share of what it
  // thinks you are worth; step: how far it moves toward your ask; pat: counters before a final offer; yrs: the lengths it
  // likes; win: games an offer stays on the table; w: what it pays for (buzz = fame and fans, perf = how good you are,
  // youth = the future, steady = consistency, fit = who you are). These are tendencies: all three can make a big offer.
  // v82 the brands' own athletes (Shine): players a brand signed by name. They are signed once in every career (day one of
  // a new league, or the next time an older save is opened), for `yrs` seasons. After that it is an ordinary deal: it
  // runs out, gets extended or is beaten by another brand under the same rules as everybody else's. sig: he has his own shoe.
  var ATHLETES = {
    boxis: [
      { name: 'Orion Castellanos', yrs: 4, sig: 1 },   // The Starboys
      { name: 'Bogdan Tangitau', yrs: 4 },             // Prairie Hollow Bison
      { name: 'Hakim Ozuna', yrs: 4 }                  // Millstone Golems
    ]
  };
  var SHOES = {
    swish: {
      id: 'swish', name: 'SWISH', full: 'Swish', tier: 'big', c1: '#6a2bb8', c2: '#ffd23f', c3: '#ff7ac8', ink: '#ffffff',
      slogan: 'Be Seen.', since: 1979, hq: 'Skyline City',
      about: 'The biggest name in basketball shoes. Flashy campaigns, billboards in every big city, and the league\'s brightest stars.',
      rep: { id: 'chip', name: 'Chip Montclair', title: 'Chief Hype Officer', pitch: 1.18 },
      style: { first: 0.84, firstWar: 0.95, ceil: 1.14, step: 0.72, pat: 2, insult: 2, yrs: [3, 4], win: 6, w: { buzz: 0.62, perf: 0.22, youth: 0.16 }, agree: 0.7 },
      bonus: [['allstar', 'All-Star selection', 0.10], ['mvp', 'MVP award', 0.30], ['scoring', 'Scoring title', 0.12]],
      perk: 'Face-of-the-brand campaign: billboards in all six big markets.'
    },
    vest: {
      id: 'vest', name: 'THE VEST', full: 'The Vest', tier: 'mid', c1: '#17223f', c2: '#c3cad8', c3: '#ffffff', ink: '#ffffff',
      slogan: 'Wear the Work.', since: 1996, hq: 'Cobalt Harbor',
      about: 'Performance first. Lab-tested cushioning, reinforced uppers, and athletes who show up every night.',
      rep: { id: 'kessler', name: 'Victor Kessler', title: 'Chief Executive Officer', pitch: 0.82 },
      style: { first: 0.76, firstWar: 0.84, ceil: 1.07, step: 0.45, pat: 4, insult: 1, yrs: [5, 6], win: 12, w: { buzz: 0.30, perf: 0.58, steady: 0.12 }, agree: 0.35, longPay: 0.03, minYrs: 3 },
      bonus: [['games', 'Play 65 or more games', 0.06], ['allleague', 'All-League', 0.14], ['champ', 'Win the title', 0.12]],
      perk: 'Lab fitting: your shoes built around your own foot scan.'
    },
    boxis: {
      id: 'boxis', name: 'BOXI\'S', full: 'Boxi\'s', tier: 'small', c1: '#5fa8ee', c2: '#ffffff', c3: '#1f4f96', ink: '#ffffff',
      slogan: 'Still lacing up since 1964.', since: 1964, hq: 'Millstone',
      about: 'A family company that started in a garage. Classic court shoes, real comfort, and players who stay a while.',
      rep: { id: 'ray', name: 'Ray Boxi', title: 'CEO, son of the founder', pitch: 1.0 },
      style: { first: 0.74, firstWar: 0.86, ceil: 1.12, step: 0.55, pat: 3, insult: 1, yrs: [4, 6], win: 18, w: { buzz: 0.42, perf: 0.30, fit: 0.28 }, agree: 0.55, esc: 0.08, extend: 1 },
      bonus: [['loyal', 'Finish the season with the same team', 0.05], ['champ', 'Win the title', 0.12], ['allstar', 'All-Star selection', 0.06]],
      perk: 'Raises built in: the deal grows 8% every season you wear it.'
    }
  };
  var SHOE_IDS = Object.keys(SHOES);
  function homeBrand(tier) { for (var k in SHOES) if (SHOES[k].tier === tier) return k; return SHOE_IDS[0]; }

  // ------------------------------------------------------------------ industries: what a company looks for in a player
  // w: buzz (fame/fans), perf (how good), pers (personality: loud, fun, followed), local (years in town, home crowd),
  // image (a clean public image), youth (the future), hustle (work rate). img: the lowest public image it will sign.
  var IND = {
    apparel: { lab: 'Clothing', w: { buzz: 0.45, pers: 0.35, youth: 0.2 }, img: 20, pay: 1.0 },
    luxury: { lab: 'Luxury', w: { buzz: 0.35, perf: 0.25, honor: 0.3, image: 0.1 }, img: 50, pay: 1.5 },
    food: { lab: 'Food', w: { pers: 0.35, local: 0.35, buzz: 0.3 }, img: 35, pay: 0.7 },
    drink: { lab: 'Drinks', w: { buzz: 0.4, pers: 0.3, youth: 0.3 }, img: 25, pay: 0.9 },
    tech: { lab: 'Tech', w: { buzz: 0.5, youth: 0.3, perf: 0.2 }, img: 30, pay: 1.2 },
    auto: { lab: 'Cars', w: { local: 0.5, buzz: 0.3, image: 0.2 }, img: 40, pay: 0.9 },
    fitness: { lab: 'Fitness', w: { perf: 0.45, hustle: 0.35, buzz: 0.2 }, img: 30, pay: 0.8 },
    media: { lab: 'Media', w: { pers: 0.5, buzz: 0.5 }, img: 0, pay: 1.1 },
    finance: { lab: 'Banking', w: { image: 0.4, local: 0.3, buzz: 0.3 }, img: 60, pay: 1.0 },
    outdoor: { lab: 'Outdoors', w: { hustle: 0.3, local: 0.4, buzz: 0.3 }, img: 30, pay: 0.8 },
    local: { lab: 'Local business', w: { local: 0.6, image: 0.2, buzz: 0.2 }, img: 45, pay: 0.55 },
    travel: { lab: 'Travel', w: { buzz: 0.5, perf: 0.2, image: 0.3 }, img: 40, pay: 1.1 }
  };
  // why a company of this kind wants a player (shown on its card)
  var WHY = {
    apparel: 'Wants a player people copy: big following, a look, a bit of swagger.',
    luxury: 'Only signs established winners with a polished reputation.',
    food: 'Wants a hometown face with a personality people would share a table with.',
    drink: 'Wants energy: highlights, young fans, a name trending after games.',
    tech: 'Wants a big online following and a player the next generation watches.',
    auto: 'Wants the local favorite: years in town and a clean name for the billboard.',
    fitness: 'Wants a worker: performance, hustle, and the body to prove it.',
    media: 'Wants a personality. Loud is fine. Boring is not.',
    finance: 'Wants trust: a spotless public image and roots in the city.',
    outdoor: 'Wants a player who fits the city\'s outdoor life and outworks people.',
    local: 'Wants a neighbor: a player the city already loves.',
    travel: 'Wants a famous face with a good reputation to sell the city.'
  };

  // ------------------------------------------------------------------ the cities' own companies
  // [name, industry, product, audience, color 1, color 2, logo shape, monogram, prestige 1-3]
  // Each city's list has exactly its market's count minus the shoe brand: big 6, mid 4, small 2.
  var CITY = {
    // ---- big markets
    irn: { vibe: 'Old harbor money: yacht clubs, private banks, harbor steakhouses.', co: [
      ['Halcyon & Royce', 'luxury', 'Dive watches with a Swiss movement', 'Executives and collectors', '#14213d', '#d4af37', 'circle', 'H&R', 3],
      ['Bayfront Trust', 'finance', 'Private banking and wealth management', 'Old money and new money', '#0f2a4a', '#e8d9a8', 'shield', 'BT', 2],
      ['Admiral\'s Table', 'food', 'Harbor steakhouse: lobster and dry-aged beef', 'Date nights and deal closers', '#5a1a1a', '#e8c37a', 'square', 'AT', 2],
      ['Crown Point Motors', 'auto', 'Luxury import dealership on the Bay Road', 'Anyone who wants to be seen arriving', '#1d1d24', '#c9ccd6', 'hex', 'CPM', 2],
      ['Tidewater Tailors', 'apparel', 'Bespoke suits: the tunnel-walk fit', 'Players who dress for the walk in', '#2b2d42', '#d4af37', 'diamond', 'TT', 2],
      ['Mariner Athletic Club', 'fitness', 'Rowing machines and saltwater pools', 'Members since forever', '#14466b', '#f4f1ff', 'circle', 'MAC', 1]] },
    red: { vibe: 'Surf, sun and the coast: board shops, taco stands, sunset everything.', co: [
      ['Riptide Surf Co.', 'outdoor', 'Surfboards and board shorts', 'Surfers and beach kids', '#ff6b3d', '#2ec4b6', 'circle', 'RIP', 2],
      ['Golden Hour Eyewear', 'apparel', 'Sunglasses for the last light of the day', 'The beach crowd', '#ffb627', '#4a1a78', 'pill', 'GH', 2],
      ['Taco Tide', 'food', 'Beachside taco stands up the coast', 'Everybody after a swim', '#ff8c42', '#2a9d8f', 'square', 'TT', 1],
      ['Coastline Kombucha', 'drink', 'Fizzy wellness drinks', 'Yoga mornings and smoothie bars', '#7bd389', '#4a1a78', 'pill', 'CK', 1],
      ['Saltwater Pixel', 'tech', 'A game studio known for surfing games', 'Teenagers and streamers', '#4a1a78', '#ff6b3d', 'hex', 'SP', 2],
      ['Marquee Lane Media', 'media', 'Talent agency and streaming studio', 'Celebrity watchers', '#1a1a2e', '#ff6b3d', 'diamond', 'ML', 3]] },
    rav: { vibe: 'The city that never sleeps: neon, nightlife, arcades and fashion.', co: [
      ['Afterglow Energy', 'drink', 'A neon-pink energy drink', 'Night owls and gamers', '#ff2bd6', '#21e6ff', 'pill', 'AG', 2],
      ['Velvet Static', 'apparel', 'Streetwear sold in limited drops', 'Hype kids who camp outside stores', '#1a1a2e', '#ff2bd6', 'square', 'VS', 2],
      ['Lumen Arcade', 'tech', 'Esports arenas and arcade bars', 'Gamers and streamers', '#21e6ff', '#1a1a2e', 'hex', 'LUM', 2],
      ['Neon Mile Resorts', 'travel', 'Hotels, rooftop pools and concert halls', 'Weekend visitors', '#7209b7', '#21e6ff', 'diamond', 'NM', 3],
      ['Prism Mobile', 'tech', 'Phones with a holographic case', 'Everyone with a phone', '#3a0ca3', '#ffffff', 'circle', 'P', 3],
      ['Midnight Noodle Bar', 'food', 'Late-night ramen counters', 'The after-party crowd', '#ff2bd6', '#ffd23f', 'circle', 'MN', 1]] },
    nor: { vibe: 'A cold northern port: coffee on every corner, parkas, fish markets.', co: [
      ['Polar Roast Coffee', 'drink', 'Dark roast coffee and cold brew', 'Commuters in the snow', '#3b2416', '#9fd8ff', 'circle', 'PR', 1],
      ['Northline Outfitters', 'outdoor', 'Parkas and expedition gear', 'Anyone who goes outside up here', '#0b2a5b', '#e63946', 'shield', 'NL', 2],
      ['Cape Harbor Fish Market', 'food', 'Fish market and chowder counter', 'Locals and tourists', '#0b2a5b', '#f4f1ff', 'square', 'CH', 1],
      ['Aurora Telecom', 'tech', 'Phone and internet service', 'The whole northern half of the league', '#2ec4b6', '#0b2a5b', 'hex', 'AU', 3],
      ['Lighthouse Mutual', 'finance', 'Home and car insurance', 'Families', '#e63946', '#f4f1ff', 'shield', 'LM', 2],
      ['Floe Fitness', 'fitness', 'Winter training gyms with ice baths', 'Early risers', '#9fd8ff', '#0b2a5b', 'circle', 'FF', 1]] },
    zep: { vibe: 'Skyscrapers, media headquarters and fashion week.', co: [
      ['Maison Altura', 'luxury', 'A fashion house with a runway show every season', 'Front-row people', '#111111', '#f4f1ff', 'diamond', 'MA', 3],
      ['Skyline Daily Network', 'media', 'A sports talk TV network', 'Everybody with an opinion', '#1e90ff', '#ff3e7f', 'square', 'SDN', 3],
      ['Rooftop Slice', 'food', 'Pizza by the slice, open until 4 AM', 'The whole city', '#e63946', '#ffd23f', 'circle', 'RS', 1],
      ['Metro Line Mobile', 'tech', 'Phones and fast internet', 'Commuters and students', '#1e90ff', '#ffffff', 'hex', 'ML', 2],
      ['Uptown Threads', 'apparel', 'Sneaker boutique and streetwear', 'Collectors and resellers', '#ff3e7f', '#1e1e1e', 'square', 'UT', 2],
      ['Highrise Health Clubs', 'fitness', 'Gyms on the 40th floor', 'Busy professionals', '#2ec4b6', '#14122b', 'shield', 'HH', 2]] },
    mos: { vibe: 'Sun, palm trees and royalty: resorts, jewelers, abuela\'s cooking.', co: [
      ['Casa Solera Resorts', 'travel', 'Beach resorts and golf', 'Vacationers', '#f2c14e', '#4b1d8f', 'diamond', 'CS', 3],
      ['Sol Dorado Jewelers', 'luxury', 'Gold chains and championship rings', 'People who celebrate big', '#4b1d8f', '#f2c14e', 'circle', 'SD', 3],
      ['Abuela Rosa\'s Cocina', 'food', 'Family restaurant: tamales and big portions', 'Families after church', '#c1121f', '#f2c14e', 'square', 'AR', 1],
      ['Rey Motors', 'auto', 'Car dealership on the Royal Highway', 'First-car buyers and dads', '#4b1d8f', '#ffffff', 'shield', 'REY', 2],
      ['Monarca Agua Fresca', 'drink', 'Fresh fruit drinks in tall cups', 'Everyone in the heat', '#ff9f1c', '#2ec4b6', 'pill', 'MON', 1],
      ['Telesol', 'media', 'TV network famous for its dramas', 'Grandmothers and night owls', '#f2c14e', '#c1121f', 'hex', 'TS', 2]] },
    // ---- mid-size markets
    kes: { vibe: 'Windy cliffs and an air show every summer.', co: [
      ['Kestrel Air', 'travel', 'Regional airline', 'Business travelers', '#3a6df0', '#ffd23f', 'diamond', 'KA', 2],
      ['Cliffside Climbing Co.', 'fitness', 'Climbing gyms', 'Students and weekend climbers', '#ffd23f', '#3a6df0', 'shield', 'CC', 1],
      ['Comet Burger', 'food', 'Burgers with a fried egg on everything', 'Kids and late shifts', '#e63946', '#ffd23f', 'circle', 'CB', 1],
      ['Updraft Labs', 'tech', 'Camera drones', 'Gadget people', '#14122b', '#3a6df0', 'hex', 'UD', 2]] },
    gln: { vibe: 'A leafy college town: bookshops, tea rooms, ivy.', co: [
      ['Hoot & Page Books', 'local', 'Independent bookstore', 'Students and professors', '#6b4fa0', '#2ec4b6', 'circle', 'H&P', 1],
      ['Glen Valley Tea Co.', 'drink', 'Loose-leaf tea and iced tea', 'Readers and grandparents', '#2d6a4f', '#f2e3c6', 'circle', 'GV', 1],
      ['Ivy Lane Outfitters', 'apparel', 'Sweaters, polos and loafers', 'Campus crowds', '#1b4332', '#f2e3c6', 'shield', 'IL', 2],
      ['Owlet Learning', 'tech', 'A homework app', 'Students and parents', '#2ec4b6', '#6b4fa0', 'hex', 'OW', 1]] },
    cal: { vibe: 'A working fishing bay: ferries, sailboats and chowder.', co: [
      ['Gull\'s Catch Chowder House', 'food', 'Chowder in a bread bowl', 'Dock workers and tourists', '#4fa3e0', '#f4f1ff', 'square', 'GC', 1],
      ['Bayline Ferries', 'travel', 'Ferries across the bay', 'Commuters', '#1d3fa8', '#f4f1ff', 'pill', 'BL', 1],
      ['Calder Sailcloth', 'outdoor', 'Sailing jackets', 'Sailors and wannabe sailors', '#f4f1ff', '#1d3fa8', 'shield', 'CS', 2],
      ['Saltwater Credit Union', 'finance', 'A credit union for fishing families', 'Working families', '#2a9d8f', '#f4f1ff', 'circle', 'SCU', 1]] },
    fro: { vibe: 'Snow nine months a year: ski lifts, parkas, hot cocoa.', co: [
      ['Yeti Peak Ski Resort', 'travel', 'Ski resort and lodges', 'Skiers and snowboarders', '#9fb8d0', '#2a2650', 'diamond', 'YP', 2],
      ['Frostline Parkas', 'outdoor', 'Puffer jackets', 'Everybody, all winter', '#2a2650', '#9fb8d0', 'shield', 'FL', 2],
      ['Hearthside Cocoa', 'food', 'Hot cocoa and marshmallows', 'Families after sledding', '#6b3a20', '#f2e3c6', 'circle', 'HC', 1],
      ['Glacier Gym', 'fitness', 'Gyms with cold plunges', 'Tough people', '#4fa3e0', '#14122b', 'hex', 'GG', 1]] },
    dun: { vibe: 'An old factory town that made the lanterns: glassworks, diners, work boots.', co: [
      ['Dunmore Glassworks', 'local', 'Hand-blown glass and lamps since 1902', 'The whole town', '#ffb627', '#3d2c8d', 'circle', 'DG', 2],
      ['Lantern Light Diner', 'food', 'A 24-hour diner by the arena', 'Fans after games', '#3d2c8d', '#ffb627', 'square', 'LL', 1],
      ['Ironworks Boots', 'apparel', 'Steel-toe work boots and jackets', 'People who work with their hands', '#5a3a1a', '#ffb627', 'shield', 'IW', 2],
      ['Old Dunmore Auto', 'auto', 'Used-car lot on Furnace Street', 'Everybody\'s first car', '#c1121f', '#f4f1ff', 'pill', 'ODA', 1]] },
    brw: { vibe: 'Clear lakes and green parks: kayaks, spring water, farmers\' markets.', co: [
      ['Clearspring Water', 'drink', 'Bottled spring water', 'Runners and families', '#1f9e6e', '#f9e79f', 'pill', 'CS', 1],
      ['Heron Paddle Co.', 'outdoor', 'Kayaks and paddleboards', 'Lake people', '#f9e79f', '#1f9e6e', 'circle', 'HP', 1],
      ['Greenleaf Grocers', 'local', 'Local grocery chain', 'Everyone in town', '#2d6a4f', '#ffffff', 'square', 'GL', 1],
      ['Lakeshore Bank', 'finance', 'Community bank', 'Families and small businesses', '#1b4332', '#f9e79f', 'shield', 'LB', 2]] },
    emb: { vibe: 'A steel city built around a forge: barbecue pits and hot sauce.', co: [
      ['Ember Pit BBQ', 'food', 'Smoked brisket and burnt ends', 'Anyone hungry', '#8e3b2f', '#d9893b', 'square', 'EP', 1],
      ['Firebrand Hot Sauce', 'food', 'Hot sauce sold league-wide', 'Spice chasers', '#ff4a1c', '#ffd23f', 'pill', 'FB', 2],
      ['Forgeworks Steel', 'local', 'The steel mill that built the city', 'Workers and their families', '#3a3a46', '#d9893b', 'shield', 'FW', 2],
      ['Rhino Grip Gym', 'fitness', 'Powerlifting gyms', 'Lifters', '#8e3b2f', '#f4f1ff', 'hex', 'RG', 1]] },
    jun: { vibe: 'High desert: turquoise, chiles and solar panels.', co: [
      ['Turquoise Trail Jewelry', 'luxury', 'Silver and turquoise jewelry', 'Collectors and tourists', '#2aa198', '#d4a017', 'diamond', 'TT', 1],
      ['Sundog Solar', 'tech', 'Rooftop solar panels', 'Homeowners', '#d4a017', '#7a3e9d', 'hex', 'SS', 2],
      ['Flats Chile Co.', 'food', 'Roasted green chiles', 'Locals every fall', '#2d6a4f', '#d4a017', 'circle', 'FC', 1],
      ['Dust Devil Denim', 'apparel', 'Rugged jeans', 'Ranch hands and hipsters', '#3d5f95', '#d4a017', 'square', 'DD', 1]] },
    sal: { vibe: 'Salt marshes and the gulf: crawfish boils, airboats, bait shops.', co: [
      ['Kraken Crawfish Shack', 'food', 'Crawfish boils', 'Big tables of friends', '#c1121f', '#9be564', 'square', 'KC', 1],
      ['Marsh Runner Airboats', 'travel', 'Airboat tours of the marsh', 'Tourists', '#0f5e63', '#9be564', 'pill', 'MR', 1],
      ['Brackish Brew', 'drink', 'Lime energy soda', 'Teenagers', '#9be564', '#0f5e63', 'circle', 'BB', 1],
      ['Tidewater Tackle', 'outdoor', 'Fishing gear', 'Fishermen', '#0f5e63', '#ffd23f', 'shield', 'TW', 1]] },
    cob: { vibe: 'A shipping harbor turned tech hub, and the denim mills by the docks.', co: [
      ['Cobalt Denim Co.', 'apparel', 'Selvedge jeans', 'Fashion people and workers', '#1d3fa8', '#7fdbff', 'square', 'CD', 2],
      ['Portside Cloud', 'tech', 'Software company in the old warehouses', 'Startups', '#7fdbff', '#1d3fa8', 'hex', 'PC', 2],
      ['Dockside Dumplings', 'food', 'Dumpling house by the cranes', 'Lunch rush', '#e63946', '#f4f1ff', 'circle', 'DD', 1],
      ['Tidal Wave Energy', 'drink', 'Blue energy drink', 'Gamers and night shifts', '#3a86ff', '#ffffff', 'pill', 'TW', 1]] },
    sol: { vibe: 'An old pirate port turned beach town: resorts, fish and chips, black flags.', co: [
      ['Corsair Cove Resort', 'travel', 'Beach resort with a pirate ship pool', 'Families on vacation', '#0b1e3f', '#e63946', 'diamond', 'CC', 2],
      ['Black Flag Apparel', 'apparel', 'Skull-and-crossbones hoodies', 'Skaters and fans', '#111111', '#e63946', 'shield', 'BF', 1],
      ['Captain\'s Fish & Chips', 'food', 'Fish and chips on the pier', 'Everybody on the boardwalk', '#e63946', '#ffd23f', 'square', 'CF', 1],
      ['Anchor Down Gym', 'fitness', 'Boxing and conditioning gym', 'Fighters', '#0b1e3f', '#f4f1ff', 'hex', 'AD', 1]] },
    thw: { vibe: 'An old-world town of rose gardens, tea rooms and the spring horse race.', co: [
      ['Briar & Bloom', 'local', 'Florist famous for its roses', 'Weddings and apologies', '#c1121f', '#2d6a4f', 'circle', 'B&B', 1],
      ['Stag & Crown Tailors', 'luxury', 'Tweed suits and tailoring', 'Gentlemen, mostly', '#2d6a4f', '#f1faee', 'shield', 'S&C', 2],
      ['Hollyhock Bakery', 'food', 'Scones and pies', 'Sunday mornings', '#f1faee', '#c1121f', 'square', 'HB', 1],
      ['Old Thornwick Bank', 'finance', 'A bank older than the league', 'Old families', '#1b4332', '#d4af37', 'shield', 'OTB', 2]] },
    stf: { vibe: 'Home of the big observatory: rockets, late-night diners, star parties.', co: [
      ['Starfall Aerospace', 'tech', 'Rocket engines and satellites', 'Engineers and dreamers', '#14122b', '#ff9f1c', 'hex', 'SA', 2],
      ['Meteor Diner', 'food', 'A chrome diner open all night', 'Stargazers and night shifts', '#ff9f1c', '#14122b', 'square', 'MD', 1],
      ['Comet Fuel', 'drink', 'Energy drink in a silver can', 'Students in finals week', '#c3cad8', '#ff9f1c', 'pill', 'CF', 1],
      ['Stargazer Radio', 'media', 'Sports talk radio, 99.1 FM', 'Drivers and die-hards', '#3d3870', '#ffd23f', 'circle', '99.1', 1]] },
    hic: { vibe: 'A mountain city: climbing walls, trail mix, wind turbines on the ridge.', co: [
      ['Condor Peak Gear', 'outdoor', 'Climbing and hiking gear', 'Climbers', '#9d0208', '#ffba08', 'shield', 'CP', 2],
      ['Summit Trail Mix', 'food', 'Trail mix and protein bars', 'Hikers and kids\' lunches', '#ffba08', '#5a3a1a', 'circle', 'STM', 1],
      ['Highwind Energy', 'local', 'The wind farm on the ridge', 'The whole valley', '#2ec4b6', '#f4f1ff', 'hex', 'HW', 2],
      ['Altitude Athletic Club', 'fitness', 'High-altitude training center', 'Athletes', '#9d0208', '#f4f1ff', 'diamond', 'AAC', 1]] },
    blm: { vibe: 'Mesas and rodeos: chili cook-offs, cowboy boots, solar fields.', co: [
      ['Scorpion Chili Co.', 'food', 'Five-alarm chili in a can', 'Tailgaters', '#c1121f', '#ffbe0b', 'circle', 'SC', 1],
      ['Mesa Rodeo Western Wear', 'apparel', 'Boots, hats and pearl-snap shirts', 'Rodeo fans', '#3a86ff', '#ffbe0b', 'shield', 'MR', 1],
      ['Bright Mesa Solar', 'tech', 'Solar farms', 'Homeowners', '#ffbe0b', '#3a86ff', 'hex', 'BM', 2],
      ['Desert Rose Motors', 'auto', 'Pickup trucks on Route 9', 'Ranchers', '#e76f51', '#f4f1ff', 'pill', 'DR', 1]] },
    slv: { vibe: 'The artsy side of the league: record stores, coffee bars, skate parks.', co: [
      ['Silver Needle Records', 'media', 'Record label and vinyl shop', 'Music nerds', '#adb5bd', '#7209b7', 'circle', 'SN', 1],
      ['Lakeside Pour', 'drink', 'Pour-over coffee', 'Artists and laptops', '#5a3a22', '#adb5bd', 'circle', 'LP', 1],
      ['Stingray Skate Co.', 'apparel', 'Skateboards and decks with art on them', 'Skaters', '#7209b7', '#adb5bd', 'square', 'SR', 1],
      ['Moonstone Studios', 'media', 'Animation and streaming studio', 'Creative people', '#3a0ca3', '#f4f1ff', 'diamond', 'MS', 2]] },
    oak: { vibe: 'Deep forests and lumber yards: furniture, sausages, maple syrup.', co: [
      ['Hollow Oak Furniture', 'local', 'Handmade oak furniture', 'Homeowners', '#606c38', '#dda15e', 'shield', 'HO', 1],
      ['Boarhead Sausage Co.', 'food', 'Smoked sausages', 'Grillers', '#8e3b2f', '#dda15e', 'circle', 'BH', 1],
      ['Timberline Workwear', 'apparel', 'Flannel and canvas jackets', 'Workers and campers', '#c1121f', '#2a2a2a', 'square', 'TL', 1],
      ['Maple Run Syrup', 'food', 'Maple syrup and pancake mix', 'Breakfast lovers', '#bc6c25', '#fefae0', 'pill', 'MR', 1]] },
    cyp: { vibe: 'Bayou and brass bands: gumbo, riverboats, hot sauce, jazz.', co: [
      ['Bayou Brass Jazz Hall', 'media', 'Jazz club and live music hall', 'Night owls', '#2a9d8f', '#ffd23f', 'circle', 'BB', 1],
      ['Gumbo Queen Kitchen', 'food', 'Gumbo and beignets', 'The whole delta', '#e76f51', '#2a9d8f', 'square', 'GQ', 1],
      ['Riverboat Royale', 'travel', 'Riverboat dinner cruises', 'Couples and tourists', '#264653', '#e9c46a', 'diamond', 'RR', 1],
      ['Delta Heat Hot Sauce', 'food', 'Pepper sauce', 'Spice lovers', '#c1121f', '#f4f1ff', 'pill', 'DH', 1]] },
    // ---- small markets
    lum: { vibe: 'Rural meadows: honey farms, the county fair, fireflies in June.', co: [
      ['Meadowglow Honey', 'food', 'Wildflower honey', 'Farmers\' market regulars', '#ffe74c', '#2d6a4f', 'hex', 'MG', 1],
      ['Volt Feed & Supply', 'local', 'Feed store and hardware', 'Every farm in the county', '#2d6a4f', '#ffe74c', 'square', 'VF', 1]] },
    ash: { vibe: 'Giant trees and quiet roads: cabins, camping, the creamery.', co: [
      ['Big Timber Outfitters', 'outdoor', 'Camping gear', 'Campers and hunters', '#b5301f', '#f2e3c6', 'shield', 'BT', 1],
      ['Redwood Valley Creamery', 'food', 'Ice cream and milkshakes', 'Kids and summer nights', '#f2e3c6', '#b5301f', 'circle', 'RV', 1]] },
    tal: { vibe: 'Wheat fields to the horizon: tractors, grain silos, pancake breakfasts.', co: [
      ['Hollow Creek Tractor', 'auto', 'Tractors and farm trucks', 'Farm families', '#e9c46a', '#5a3a1a', 'shield', 'HC', 1],
      ['Golden Prairie Pancakes', 'food', 'Pancake house off the highway', 'Truckers and families', '#5a3a1a', '#e9c46a', 'circle', 'GP', 1]] },
    ves: { vibe: 'Pine woods and ghost stories: candle shops, cabins, haunted tours.', co: [
      ['Pinecone Candle Co.', 'local', 'Pine-scented candles', 'Cabin people', '#1b4332', '#c8b6ff', 'pill', 'PC', 1],
      ['Phantom Hollow Tours', 'travel', 'Haunted forest tours', 'Brave tourists', '#c8b6ff', '#1b4332', 'diamond', 'PH', 1]] },
    gra: { vibe: 'A mill town on the river: flour, bread and good tools.', co: [
      ['Millstone Bakehouse', 'food', 'Bread and cinnamon rolls', 'The morning line', '#e0b85a', '#b8432f', 'circle', 'MB', 1],
      ['Granite & Grit Hardware', 'local', 'Hardware store', 'Everyone fixing something', '#b8432f', '#e0b85a', 'square', 'G&G', 1]] },
    cpl: { vibe: 'An old railroad stop: boots, saddles and a coffee counter by the tracks.', co: [
      ['Junction Boot & Saddle', 'apparel', 'Cowboy boots', 'Ranchers and line dancers', '#c1662f', '#2aa198', 'shield', 'JB', 1],
      ['Coyote Coffee Stop', 'drink', 'Coffee counter by the tracks', 'Early trains and truckers', '#2aa198', '#c1662f', 'circle', 'CC', 1]] }
  };
  var TIER_N = { big: 7, mid: 5, small: 3 };

  // ------------------------------------------------------------------ small tools
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function round50(v) { return Math.max(50, Math.round(v / 50) * 50); }
  function money(k) { k = +k || 0; if (!k) return '$0'; var m = k / 1000; return '$' + (m >= 100 ? Math.round(m) : m >= 10 ? Math.round(m * 10) / 10 : m >= 1 ? Math.round(m * 100) / 100 : Math.round(m * 1000) / 1000) + 'M'; }
  function moneyK(k) { k = Math.round(+k || 0); return k >= 1000 ? money(k) : '$' + k + 'K'; }
  function sur(n) { var p = String(n || '').split(' '); return p[p.length - 1]; }
  function fill(t, m) { return String(t).replace(/\{(\w+)\}/g, function (a, k) { return m && m[k] != null ? m[k] : a; }); }
  // the career's own dice (saved with the career, so a reload rolls the same)
  function R(E) { var x = (E.r = (E.r + 0x6D2B79F5) >>> 0), t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function pickW(E, items, wf) { var tot = 0, ws = items.map(function (x) { var w = Math.max(0, wf(x)); tot += w; return w; }); if (!tot) return null; var r = R(E) * tot; for (var i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; } return items[items.length - 1]; }

  // ------------------------------------------------------------------ state (st.end, saved with the career)
  function ensure(st) {
    var E = st.end;
    if (!E || E.v !== 1) {
      E = st.end = { v: 1, r: hash((st.player && st.player.name) + ':' + (st.seed || 0) + ':endorse'), gi: 0, nid: 1, offers: [], deals: [], rel: {}, loc: {},
        log: [], pending: null, cdShoe: 0, cdLocal: 0, cdPromo: 0, earn: 0, es: {}, bon: {}, form: [], fh: [], promo: null, sigs: [], hist: [], season: st.season, tm: {} };
    }
    SHOE_IDS.forEach(function (id) { if (!E.rel[id]) E.rel[id] = { v: 0, decl: 0, signed: 0, cd: 0, dS: 0, dB: 0, appr: 0, seen: 0 }; });
    if (E.tm[st.season] == null && st.player) E.tm[st.season] = st.player.teamId;
    return E;
  }
  function log(st, e) {
    var E = ensure(st); e.s = st.season; e.gi = E.gi; e.tw = 0;
    E.log.push(e); if (E.log.length > 80) E.log.splice(0, E.log.length - 80);
  }
  function brand(id) { return SHOES[id] || null; }
  function myTeam(st) { var S = SimM(); return S && S.myTeam ? S.myTeam(st) : null; }
  function teamOf(st, id) { var S = SimM(); return S && S.team ? S.team(st, id) : null; }
  function marketOf(st, t) { t = t || myTeam(st); return (t && t.fo && t.fo.market) || 'mid'; }
  function regN(st) { var S = SimM(); return S && S.regGames ? S.regGames(st) : 82; }
  function payShare(st) { var S = SimM(); return S && S.payShare ? S.payShare(st) : 1 / regN(st); }
  // v74: offers, gaps and promos were timed on a 24-game season. The clock (E.gi) moves by this much a game and the chances
  // after a game are scaled by it, so a season brings as many of them as it always did
  function pace(st) { var S = SimM(); return S && S.seasonPace ? S.seasonPace(st) : 1; }

  // ------------------------------------------------------------------ the city's companies
  // companies(st, teamId) -> the market's shoe brand first, then the city's own (big 7, mid 5, small 3)
  function companies(st, tid) {
    var t = teamOf(st, tid || (st.player && st.player.teamId)); if (!t) return [];
    return companiesFor(t, marketOf(st, t));
  }
  // the same list from a team and its market alone (no save yet: the draft-night city preload in arrival.js)
  function companiesFor(t, mk) {
    var n = TIER_N[mk] || 5, out = [shoeCo(homeBrand(mk))], c = CITY[t.id];
    var list = c ? c.co : [];
    for (var i = 0; i < list.length && out.length < n; i++) out.push(localCo(t, i));
    return out;
  }
  function shoeCo(b) { var B = SHOES[b]; return { id: b, shoe: 1, name: B.full, ind: 'shoe', indLab: 'Shoes', product: 'Basketball shoes', aud: B.about, c1: B.c1, c2: B.c2, shape: 'brand', mono: B.name, prestige: 3, why: 'The big one. A shoe deal makes a player a brand.' }; }
  function localCo(t, i) {
    var c = CITY[t.id] && CITY[t.id].co[i]; if (!c) return null;
    return { id: t.id + ':' + i, tid: t.id, name: c[0], ind: c[1], indLab: IND[c[1]].lab, product: c[2], aud: c[3], c1: c[4], c2: c[5], shape: c[6], mono: c[7], prestige: c[8], why: WHY[c[1]],
      pres: ['call', 'letter', 'visit'][hash(t.id + ':' + i + ':p') % 3] };
  }
  function coById(st, id) {
    if (SHOES[id]) return shoeCo(id);
    var k = String(id).split(':'), t = teamOf(st, k[0]);
    return t ? localCo(t, +k[1]) : null;
  }

  // ------------------------------------------------------------------ popularity, as the game already keeps it
  function bankHit(st) { try { var M = window.HR && window.HR.Money; return M && M.imageHit ? M.imageHit(st) : 0; } catch (e) { return 0; } }
  var GRADE_N = { 'A+': 1, A: 0.8, 'B+': 0.5, B: 0.3, 'C+': 0, C: -0.3, D: -0.7 };
  function profile(st) {
    var S = SimM(), P = st.player, E = ensure(st), F = FOM();
    var fans = Math.max(0, +P.fans || 0), fame = +P.fame || 0;
    var H = S && S.myHonors ? S.myHonors(st) : { asAll: 0, ringsAll: 0, yrs: 0 }, aw = { MVP: 0, ROY: 0, AL: 0, ST: 0 };
    ((P.career && P.career.seasons) || []).forEach(function (s) { (s.awards || []).forEach(function (a) { if (a === 'MVP') aw.MVP++; else if (a === 'Rookie of the Year') aw.ROY++; else if (a === 'All-League') aw.AL++; else if (a === 'Scoring title') aw.ST++; }); });
    var honor = clamp(H.asAll * 2.5 + aw.MVP * 6 + aw.ROY * 2 + aw.AL * 2 + aw.ST * 2 + H.ringsAll * 4, 0, 20);
    var fansPart = clamp((Math.log(Math.max(fans, 1000)) / Math.LN10 - 4) * 20, 0, 62);
    var fa = E.form.length ? E.form.reduce(function (a, b) { return a + b; }, 0) / E.form.length : 0;
    var buzz = clamp(fansPart + fame * 0.25 + honor + fa * 4, 0, 100);
    var ovr = S && S.ovr ? S.ovr(P) : 60, a = null;
    try { a = S.seasonAvg(st, { isMe: true }); } catch (e) { a = null; }
    var ppg = a && a.g >= 3 ? a.pts : 10;
    var perf = clamp(clamp((ovr - 55) * 2.2, 0, 90) + (a && a.g >= 3 ? clamp((ppg - 10) * 0.8, -8, 14) : 0), 0, 100);
    var old = E.fh.length ? E.fh[0] : fans, growth = old > 0 ? fans / old : 1;
    var youth = clamp((26 - (P.age || 22)) * 9, 0, 60) + clamp((growth - 1) * 60, 0, 40);
    var tr = function (k) { return P.traits && P.traits[k] != null ? +P.traits[k] : 50; };
    var haters = +P.haters || 0, relPen = 0;
    try { if (F && F.relWord && P.rel) { if (/Broken|Poor/.test(F.relWord(P.rel.gm.v))) relPen += 5; if (/Broken|Poor/.test(F.relWord(P.rel.coach.v))) relPen += 5; } } catch (e2) { relPen = 0; }
    var image = clamp(64 + (tr('compassion') - 50) * 0.35 + honor * 0.6 + Math.min(GW_MAX, E.gw || 0) - Math.min(40, haters * 0.06) - relPen - bankHit(st), 0, 100);   // v31.1: + goodwill; v39.5: - defaulting on the bank
    var pers = clamp(fame * 0.5 + Math.min(30, haters * 0.04) + fansPart * 0.4, 0, 100);
    var yrsTeam = H.yrs || 0, local = clamp(10 + yrsTeam * 14 + (P.legendOf ? 30 : 0) + fame * 0.2, 0, 100);
    var steady = clamp(50 + fa * 30 + (ovr - 60), 0, 100);
    return { fans: fans, fame: fame, buzz: Math.round(buzz), perf: Math.round(perf), youth: Math.round(youth), image: Math.round(image), pers: Math.round(pers),
      local: Math.round(local), steady: Math.round(steady), honor: honor, hustle: tr('hustle'), comp: tr('composure'), compassion: tr('compassion'),
      asAll: H.asAll || 0, rings: H.ringsAll || 0, yrsTeam: yrsTeam, ovr: Math.round(ovr), ppg: ppg, age: P.age, haters: haters, market: marketOf(st), growth: growth };
  }
  var BUZZ_WORDS = [[15, 'Unknown'], [30, 'Local name'], [45, 'Rising'], [60, 'Known league-wide'], [75, 'Star'], [88, 'Superstar'], [101, 'Global icon']];
  function buzzWord(b) { for (var i = 0; i < BUZZ_WORDS.length; i++) if (b < BUZZ_WORDS[i][0]) return BUZZ_WORDS[i][1]; return 'Global icon'; }
  function imageWord(v) { return v >= 88 ? 'Spotless' : v >= 72 ? 'Great' : v >= 58 ? 'Good' : v >= 42 ? 'Mixed' : v >= 25 ? 'Controversial' : 'Toxic'; }
  function relWord(v) { return v >= 40 ? 'Family' : v >= 15 ? 'Warm' : v > -10 ? 'Neutral' : v > -30 ? 'Cool' : 'Frosty'; }

  // ------------------------------------------------------------------ what a shoe brand thinks you're worth ($K a year)
  function fitOf(b, pr) {
    if (b === 'swish') return clamp(0.9 + clamp((pr.ppg - 14) / 60, -0.05, 0.12) + pr.youth / 600 + (pr.market === 'big' ? 0.06 : 0) + pr.pers / 1000, 0.85, 1.22);
    if (b === 'vest') return clamp(0.88 + (pr.hustle - 50) / 250 + (pr.comp - 50) / 300 + pr.perf / 600 + (pr.steady - 50) / 500, 0.85, 1.2);
    if (b === 'boxis') return clamp(0.9 + (pr.compassion - 50) / 200 + Math.min(0.12, pr.yrsTeam * 0.03) + (pr.image - 60) / 400 + (pr.market === 'small' ? 0.04 : 0), 0.85, 1.22);
    return 1;
  }
  function shoeValue(st, b, pr) {
    var rel = ensure(st).rel[b], relM = 1 + clamp(rel ? rel.v : 0, -40, 60) / 400;
    return valueCore(b, pr, relM);
  }
  function valueCore(b, pr, relM) {   // v32: the same worth for anybody in the league (relM: how the brand feels about him)
    var B = SHOES[b], w = B.style.w, fit = fitOf(b, pr), x = { buzz: pr.buzz, perf: pr.perf, youth: pr.youth, steady: pr.steady, fit: clamp((fit - 0.85) / 0.25 * 100, 0, 100) }, sc = 0;
    for (var k in w) sc += w[k] * (x[k] || 0);
    return { v: round50((250 + 42000 * Math.pow(clamp(sc, 0, 100) / 100, 2.25)) * fit * relM), fit: fit, score: Math.round(sc) };
  }
  // a local company's interest: its industry's mix of what it looks for, against its prestige
  var PRESTIGE_MIN = [0, 14, 26, 42], PRESTIGE_PAY = [0, 0.6, 1, 1.8], MARKET_PAY = { big: 1.25, mid: 1, small: 0.8 };
  function localScore(co, pr) {
    var w = IND[co.ind].w, x = { buzz: pr.buzz, perf: pr.perf, pers: pr.pers, local: pr.local, image: pr.image, youth: pr.youth, hustle: pr.hustle, honor: pr.honor * 5 }, sc = 0;
    for (var k in w) sc += w[k] * (x[k] || 0);
    return Math.round(sc);
  }
  function localValue(st, co, pr, sc) { return round50((60 + 2400 * Math.pow(clamp(sc, 0, 100) / 100, 2)) * PRESTIGE_PAY[co.prestige] * (MARKET_PAY[pr.market] || 1) * IND[co.ind].pay); }
  function localInterest(st, co, pr) {
    var sc = localScore(co, pr), min = PRESTIGE_MIN[co.prestige], fansMin = CONFIG.LOCAL_MIN_FANS * [0, 1, 3, 10][co.prestige];
    var ok = sc >= min && pr.image >= IND[co.ind].img && pr.fans >= fansMin;
    return { sc: sc, min: min, ok: ok, ratio: Math.min(sc / min, pr.fans / Math.max(1, fansMin)), img: pr.image >= IND[co.ind].img };
  }

  // ------------------------------------------------------------------ deals and offers
  function isOpen(o) { return o.st === 'new' || o.st === 'table' || o.st === 'neg'; }
  function activeShoe(st, s) { s = s == null ? st.season : s; var E = ensure(st); for (var i = 0; i < E.deals.length; i++) { var d = E.deals[i]; if (d.kind === 'shoe' && d.start <= s && d.end >= s && !d.gone) return d; } return null; }
  function futureShoe(st) { var E = ensure(st); for (var i = 0; i < E.deals.length; i++) { var d = E.deals[i]; if (d.kind === 'shoe' && d.start > st.season && !d.gone) return d; } return null; }
  function activeDeals(st) { var E = ensure(st), s = st.season; return E.deals.filter(function (d) { return !d.gone && d.start <= s && d.end >= s; }); }
  function annual(d, s) { var a = d.amt * Math.pow(1 + (d.esc || 0), Math.max(0, s - d.start)); if (d.sig) a *= 1.2; return round50(a); }
  function offerTotal(o) { var t = 0; for (var i = 0; i < o.yrs; i++) t += o.amt * Math.pow(1 + (o.esc || 0), i); return round50(t); }
  function find(E, id) { for (var i = 0; i < E.offers.length; i++) if (E.offers[i].id === id) return E.offers[i]; return null; }
  function yrsFactor(o, y) {
    if (o.kind !== 'shoe') return 1;
    var s = SHOES[o.b].style, lo = s.yrs[0], hi = s.yrs[1];
    if (y >= lo && y <= hi) return 1 + (s.longPay && y > 4 ? s.longPay * (y - 4) : 0);
    if (y < lo) return o.b === 'boxis' ? 1 - 0.05 * (lo - y) : 1 - 0.04 * (lo - y);
    return o.b === 'vest' ? 1 + s.longPay * (y - 4) : o.b === 'swish' ? 1 - 0.05 * (y - hi) : 1 - 0.02 * (y - hi);
  }

  function makeShoeOffer(st, b, pr) {
    var E = ensure(st), B = SHOES[b], s = B.style, val = shoeValue(st, b, pr), cur = activeShoe(st), rel = E.rel[b];
    var rivals = E.offers.filter(function (o) { return o.kind === 'shoe' && o.b !== b && isOpen(o) && o.st !== 'new'; }), war = rivals.length > 0;
    var ext = !!(cur && cur.b === b), loyal = ext ? 1 + 0.04 * Math.min(5, st.season - cur.start + 1) : 1;
    var max = round50(val.v * s.ceil * loyal * (war ? 1.08 : 1));
    var first = war ? s.firstWar : s.first; if (b === 'swish' && pr.buzz >= 72) first = Math.max(first, 0.92);
    var yrs = s.yrs[0] + (R(E) < 0.5 ? 0 : 1);
    var start = st.phase === 'offseason' ? st.season + 1 : st.season;
    if (cur && !ext) start = Math.max(start, cur.end + 1);
    var o = { id: 'o' + (E.nid++), kind: 'shoe', b: b, amt: round50(max * first), yrs: yrs, max: max, pat: s.pat, rounds: 0, st: 'new', gi: E.gi, s: st.season, left: s.win,
      start: start, war: war ? rivals.map(function (r) { return r.b; }) : null, ext: ext, esc: s.esc || 0, buzz: pr.buzz, sigClause: b === 'swish' && pr.buzz >= 75 ? 1 : 0,
      line: null, final: 0, again: rel.decl > 0 && !ext ? 1 : 0, young: pr.age <= 22 && pr.buzz < 55 ? 1 : 0, star: pr.buzz >= 72 ? 1 : 0, seasons: ext ? st.season - cur.start + 1 : 0 };
    E.offers.push(o); rel.appr++;
    log(st, { k: 'approach', id: o.id, b: b, amt: o.amt, yrs: o.yrs, war: o.war, ext: ext });
    // a second company at the door: the first one hears about it
    rivals.forEach(function (r) {
      var keen = r.b === 'swish' ? 1 : r.b === 'boxis' ? (fitOf('boxis', pr) > 1.02 ? 0.8 : 0.4) : 0.55;
      if (R(E) < keen) { r.max = round50(r.max * 1.08); r.amt = round50(Math.min(r.max, r.amt * 1.07)); r.note = 'raised after ' + SHOES[b].full + ' came calling'; r.war = (r.war || []).concat([b]); log(st, { k: 'war', id: o.id, b: r.b, b2: b, amt: r.amt }); }
      else log(st, { k: 'war', id: o.id, b: b, b2: r.b, amt: o.amt });
    });
    return o;
  }
  function makeLocalOffer(st, co, pr, li) {
    var E = ensure(st), amt = localValue(st, co, pr, li.sc), yrs = co.prestige >= 3 ? 2 + (R(E) < 0.5 ? 1 : 0) : 1 + Math.floor(R(E) * 3);
    var o = { id: 'o' + (E.nid++), kind: 'local', co: co.id, amt: round50(amt * 0.85), yrs: yrs, max: round50(amt * 1.12), pat: 2, rounds: 0, st: 'new', gi: E.gi, s: st.season, left: 8,
      start: st.phase === 'offseason' ? st.season + 1 : st.season, esc: 0, pres: co.pres, final: 0 };
    E.offers.push(o);
    log(st, { k: 'lapproach', co: co.id, amt: o.amt });
    return o;
  }

  // ------------------------------------------------------------------ who knocks tonight
  function shoeThreshold(st, b, mk) { var T = CONFIG.SHOE_FANS[b] || { big: 10000000, mid: 10000000, small: 10000000 }; return T[mk || marketOf(st)] || T.mid; }
  function shoeImage(b) { return (CONFIG.SHOE_IMAGE && CONFIG.SHOE_IMAGE[b]) || 0; }
  function shoeElig(st, pr) {
    var E = ensure(st), cur = activeShoe(st), fut = futureShoe(st);
    if (fut) return [];
    return SHOE_IDS.filter(function (b) {
      var r = E.rel[b];
      if (pr.fans < shoeThreshold(st, b, pr.market) || pr.image < shoeImage(b)) return false;
      if (E.gi < r.cd) return false;
      if (r.dS && !(st.season > r.dS || pr.buzz >= r.dB + 6)) return false;   // turned down: back next season, or once you've grown
      if (E.offers.some(function (o) { return o.kind === 'shoe' && o.b === b && isOpen(o); })) return false;
      if (cur) { if (cur.end > st.season) return false; if (st.phase === 'offseason') return false; }   // locked in until the final season
      return true;
    });
  }
  function rollApproach(st, pr) {
    var E = ensure(st);
    if (E.pending) return null;
    var el = E.gi >= E.cdShoe ? shoeElig(st, pr) : [];
    if (el.length && R(E) < CONFIG.SHOE_CHANCE * pace(st)) {
      var home = homeBrand(pr.market), cur = activeShoe(st);
      var b = pickW(E, el, function (x) { var w = x === home ? 3 : 1; if (x === 'swish') w *= 1 + pr.buzz / 60; if (cur && cur.b === x) w *= 2.5; return w; });
      var o = makeShoeOffer(st, b, pr);
      E.pending = { id: o.id, k: 'shoe', gi: E.gi }; E.cdShoe = E.gi + CONFIG.SHOE_GAP;
      return E.pending;
    }
    // smaller companies, when no shoe brand came by
    var nLocal = activeDeals(st).filter(function (d) { return d.kind === 'local'; }).length + E.offers.filter(function (o) { return o.kind === 'local' && isOpen(o); }).length;
    if (nLocal < CONFIG.MAX_LOCAL && E.gi >= E.cdLocal && pr.fans >= CONFIG.LOCAL_MIN_FANS && R(E) < CONFIG.LOCAL_CHANCE * pace(st)) {
      var held = {}; E.deals.forEach(function (d) { if (!d.gone && d.end >= st.season && d.co) held[d.co] = 1; }); E.offers.forEach(function (o) { if (o.co && isOpen(o)) held[o.co] = 1; });
      var inds = {}; E.deals.forEach(function (d) { if (!d.gone && d.end >= st.season && d.co) { var c0 = coById(st, d.co); if (c0) inds[c0.ind] = 1; } });
      var cands = companies(st).filter(function (c) {
        if (!c || c.shoe || held[c.id] || inds[c.ind]) return false;   // one company per industry: exclusivity
        var L = E.loc[c.id]; if (L && E.gi < L.cd) return false;
        if (L && L.dS && !(st.season > L.dS || pr.buzz >= L.dB + 6)) return false;
        return localInterest(st, c, pr).ok;
      });
      if (cands.length) {
        var co = pickW(E, cands, function (c) { var li = localInterest(st, c, pr); return li.sc / li.min; });
        var lo = makeLocalOffer(st, co, pr, localInterest(st, co, pr));
        E.pending = { id: lo.id, k: 'local', gi: E.gi }; E.cdLocal = E.gi + CONFIG.LOCAL_GAP;
        return E.pending;
      }
    }
    return null;
  }

  // v35: dollars go through money.js (held until payday)
  var nodeMoney = null;
  function moneyMod() {
    if (typeof window !== 'undefined') return (window.HR && window.HR.Money) || null;
    if (nodeMoney === null) { try { nodeMoney = require('./money.js'); } catch (e) { nodeMoney = false; } }
    return nodeMoney || null;
  }
  // ------------------------------------------------------------------ after every game
  function afterGame(st, night, res) {
    var E = ensure(st), P = st.player, out = { dollars: 0, deals: 0 };
    tick(st);
    if (!night || !night.my) return out;
    E.gi = Math.round((E.gi + pace(st)) * 1000) / 1000;
    try { lgNight(st, night); } catch (e) { if (typeof console !== 'undefined') console.warn('endorse league', e); }   // v32: everybody else
    var sat = !!night.my.sat, gn = GRADE_N[night.my.grade];
    if (!sat && gn != null) { E.form.push(gn); if (E.form.length > 8) E.form.shift(); }
    E.fh.push(Math.round(P.fans || 0)); while (E.fh.length > Math.round(12 / pace(st))) E.fh.shift();
    // paid like a salary: every game, at the salary's coin rate; the dollars count once per regular-season game
    var po = !!night.po;
    activeDeals(st).forEach(function (d) {
      var a = annual(d, st.season);
      out.deals++;
      if (!po) { var dd = a * payShare(st); E.earn += dd; E.es[st.season] = (E.es[st.season] || 0) + dd; d.paid = (d.paid || 0) + dd; out.dollars += dd * 1000; }
    });
    // v35: the cheques are held with the rest of your pay until the season ends (money.js)
    if (out.dollars) { var MN = moneyMod(); if (MN) MN.endorse(st, out.dollars); if (res) res.endorse = { dollars: Math.round(out.dollars), n: out.deals }; }
    var pr = profile(st);
    tableTick(st, pr);
    if (E.pending) {   // an approach nobody saw (a simmed game): the company leaves the offer with your agent
      var po2 = find(E, E.pending.id);
      if (E.gi - E.pending.gi >= CONFIG.PENDING_MAX) { if (po2 && po2.st === 'new') { po2.st = 'table'; po2.note = 'left with your agent'; } E.pending = null; }
    }
    if (E.promo) { E.promo.left--; if (E.promo.left <= 0) { E.promo = null; E.cdPromo = E.gi + CONFIG.PROMO_GAP; } }
    if (st.phase === 'offseason') payBonuses(st, st.season);
    moralsCheck(st, pr);
    if (!sat && st.phase !== 'offseason' && (P.career && sumGames(P) >= CONFIG.MIN_GAMES)) {
      sigCheck(st, pr);
      if (!E.pending) rollApproach(st, pr);
      if (!E.pending) promoRoll(st);
    }
    return out;
  }
  function sumGames(P) { return ((P.career && P.career.seasons) || []).reduce(function (a, s) { return a + (s.gp || 0); }, 0); }

  // offers on the table: they wait, then some get better, some get pulled, some just run out
  function tableTick(st, pr) {
    var E = ensure(st);
    E.offers.forEach(function (o) {
      if (o.st !== 'table') return;
      o.left--;
      if (o.kind === 'shoe') {
        var B = SHOES[o.b], v = shoeValue(st, o.b, pr).v, base = o.max / B.style.ceil;
        if (!o.imp && v > base * 1.18 && (o.b !== 'vest' || pr.perf > (o.perf0 || 0))) {
          o.imp = 1; o.max = round50(v * B.style.ceil); o.amt = round50(Math.min(o.max, Math.max(o.amt * 1.08, v * B.style.first)));
          o.note = 'improved: your stock went up'; log(st, { k: 'improve', b: o.b, amt: o.amt });
        } else if (v < base * 0.72 && R(E) < (o.b === 'swish' ? 0.35 : o.b === 'vest' ? 0.25 : 0.1)) { pull(st, o, 'withdrawn'); return; }
      }
      if (o.left <= 0) {
        if (o.kind === 'shoe' && o.b === 'boxis' && !o.ext2) { o.ext2 = 1; o.left = 8; o.note = 'Ray called: he\'s keeping it open a little longer'; log(st, { k: 'patience', b: o.b }); return; }
        pull(st, o, 'expired');
      }
    });
  }
  function pull(st, o, why) {
    var E = ensure(st); o.st = why; o.end = E.gi;
    if (o.kind === 'shoe') { var r = E.rel[o.b]; r.v -= why === 'expired' ? 5 : 3; r.cd = E.gi + (why === 'expired' ? 10 : 14); }
    else { var L = E.loc[o.co] = E.loc[o.co] || {}; L.cd = E.gi + 12; }
    log(st, { k: why === 'expired' ? 'expire' : 'withdraw', b: o.b, co: o.co, amt: o.amt });
    if (E.pending && E.pending.id === o.id) E.pending = null;
  }

  // ------------------------------------------------------------------ the season turning: deals end, bonuses paid
  var GW_MAX = 14;
  function tick(st) {
    var E = ensure(st);
    if (E.season !== st.season) {
      var s = st.season;
      // v31.1: a season as the face of local businesses is goodwill in town (+2 each)
      E.gw = Math.min(GW_MAX, (E.gw || 0) + 2 * E.deals.filter(function (d) { return d.kind === 'local' && !d.gone && !d.ended && d.start < s && d.end >= s - 1; }).length);
      E.deals.forEach(function (d) {
        if (d.gone) return;
        if (d.end < s && !d.ended) { d.ended = 1; var r = d.kind === 'shoe' ? E.rel[d.b] : null; if (r) r.v += 6; log(st, { k: 'end', b: d.b, co: d.co }); E.hist.push({ k: 'end', b: d.b, co: d.co, s: d.end }); }
        else if (d.sig && d.start <= s && d.end >= s) { d.sig.model++; log(st, { k: 'model', b: d.b, n: d.sig.model, name: d.sig.name }); st.player.fans = Math.round((st.player.fans || 0) * 1.01); }
        if (d.kind === 'shoe' && d.end === s && d.start < s && !d.warned) { d.warned = 1; log(st, { k: 'expiring', b: d.b }); }
        if (d.kind === 'shoe' && d.start <= s && d.end >= s && d.start < s) E.rel[d.b].v = Math.min(80, E.rel[d.b].v + 8);   // another season in their shoes
      });
      E.offers = E.offers.filter(function (o) { return isOpen(o) || (o.s >= s - 1); });
      E.season = s; E.es[s] = E.es[s] || 0; E.tm[s] = st.player.teamId;
    }
  }
  function payBonuses(st, s) {
    var E = ensure(st); if (E.bon[s]) return null;
    E.bon[s] = 1;
    var P = st.player, e = ((P.career && P.career.seasons) || []).filter(function (x) { return x.season === s; })[0]; if (!e) return null;
    var aw = e.awards || [], champ = e.result === 'Champions', paid = [];
    E.deals.forEach(function (d) {
      if (d.gone || d.start > s || d.end < s || !d.bonus) return;
      var a = annual(d, s);
      d.bonus.forEach(function (bk) {
        var hit = bk[0] === 'allstar' ? aw.indexOf('All-Star') >= 0 : bk[0] === 'mvp' ? aw.indexOf('MVP') >= 0 : bk[0] === 'scoring' ? aw.indexOf('Scoring title') >= 0
          : bk[0] === 'allleague' ? aw.indexOf('All-League') >= 0 : bk[0] === 'champ' ? champ : bk[0] === 'games' ? (e.gp || 0) >= gamesBar(st) : bk[0] === 'loyal' ? E.tm[s] === P.teamId : false;
        if (!hit) return;
        var k = round50(a * bk[2]), MN2 = moneyMod();
        if (MN2) MN2.endorse(st, k * 1000);
        E.earn += k; E.es[s] = (E.es[s] || 0) + k;
        paid.push({ b: d.b, co: d.co, lab: bk[1], amt: k });
      });
    });
    if (paid.length) { E.lastBonus = { s: s, list: paid }; log(st, { k: 'bonus', list: paid }); }
    return paid;
  }
  // a company that needs a clean name can walk away from a player whose image has gone bad (once a season at most)
  function moralsCheck(st, pr) {
    var E = ensure(st); if (pr.image >= 30 || E.moral === st.season) return;
    var d = activeDeals(st).filter(function (x) { if (x.kind !== 'local') return false; var c = coById(st, x.co); return c && IND[c.ind].img >= 45; })[0];
    if (!d || R(E) > 0.3 * pace(st)) return;
    E.moral = st.season; d.gone = 1; d.end = st.season;
    var L = E.loc[d.co] = E.loc[d.co] || {}; L.cd = E.gi + 40;
    log(st, { k: 'drop', co: d.co });
    E.note = { k: 'drop', co: d.co, gi: E.gi };
  }

  // ------------------------------------------------------------------ the signature shoe
  function sigName(b, P) {
    var L = sur(P.name);
    if (b === 'swish') return { name: L.toUpperCase() + ' 1', full: 'Swish ' + L + ' 1', short: L.toUpperCase() };
    if (b === 'vest') return { name: L.toUpperCase() + ' PRO 1', full: 'The Vest ' + L + ' Pro 1', short: L.toUpperCase() + ' PRO' };
    if (b === 'boxis') return { name: 'THE ' + L.toUpperCase() + ' 1', full: 'Boxi\'s ' + L + ' Classic 1', short: 'THE ' + L.toUpperCase() };
    return { name: L.toUpperCase() + ' 1', full: L + ' 1', short: L.toUpperCase() };
  }
  function sigCheck(st, pr) {
    var E = ensure(st), d = activeShoe(st);
    if (!d || d.sig || E.pending) return;
    var yrsIn = st.season - d.start, rel = E.rel[d.b].v;
    if ((yrsIn >= 1 || rel >= 45) && pr.buzz >= CONFIG.SIG_BUZZ && (pr.asAll >= 1 || pr.fame >= 70) && R(E) < CONFIG.SIG_CHANCE * pace(st))
      E.pending = { id: d.id, k: 'sig', gi: E.gi };
  }
  function sigAccept(st, did) {
    var E = ensure(st), d = E.deals.filter(function (x) { return x.id === did; })[0]; if (!d || d.sig) return null;
    var P = st.player, n = sigName(d.b, P), T = myTeam(st);
    d.sig = { name: n.name, full: n.full, short: n.short, model: 1, s: st.season, c1: SHOES[d.b].c1, c2: T ? T.primary : SHOES[d.b].c2, num: P.number };
    E.sigs.push({ b: d.b, name: n.full, s: st.season });
    E.rel[d.b].v = Math.min(90, E.rel[d.b].v + 15);
    P.fans = Math.round((P.fans || 0) * 1.04); P.fame = Math.min(100, (P.fame || 0) + 3);
    log(st, { k: 'sig', b: d.b, name: n.full, short: n.name });
    E.hist.push({ k: 'sig', b: d.b, name: n.full, s: st.season });
    if (E.pending && E.pending.k === 'sig') E.pending = null;
    return d.sig;
  }

  // ------------------------------------------------------------------ promo days: commercials, photo shoots, appearances
  var PROMO = {
    swish: [['commercial', 'Shoot a Swish commercial', 'A slow-motion dunk, a wind machine and Chip yelling "MORE ATTITUDE".'], ['billboard', 'Billboard photo shoot', 'Your face, forty feet tall, over a highway in every big market.']],
    vest: [['lab', 'Performance lab day', 'Sensors on your feet, a treadmill, and engineers who never smile.'], ['commercial', 'Shoot a Vest commercial', 'Black and white. Sweat. One word at the end: WORK.']],
    boxis: [['camp', 'Boxi\'s youth clinic', 'Ray hands out free shoes to a gym full of kids. You coach a drill.'], ['commercial', 'Shoot a Boxi\'s commercial', 'You, Ray and his dad\'s old garage. Somehow it works.']],
    local: [['appearance', 'Store appearance', 'Sign autographs at the grand opening.'], ['photoshoot', 'Photo shoot', 'A poster for the front window.'], ['commercial', 'Local TV commercial', 'Thirty seconds on the late news. Very low budget. Very sincere.']]
  };
  function gamesBar(st) { return Math.round(regN(st) * 65 / 82); }   // the 'plays most of the season' bonus: 65 of 82
  function promoRoll(st) {
    var E = ensure(st); if (E.promo || E.gi < E.cdPromo || R(E) > CONFIG.PROMO_CHANCE * pace(st)) return;
    var ds = activeDeals(st); if (!ds.length) return;
    var d = pickW(E, ds, function (x) { return x.kind === 'shoe' ? 3 : 1; }), pool = d.kind === 'shoe' ? PROMO[d.b] || PROMO.local : PROMO.local, p = pool[Math.floor(R(E) * pool.length)];
    E.promo = { d: d.id, k: p[0], lab: p[1], txt: p[2], left: 3, gi: E.gi };
  }
  function promoAct(st, a) {
    var E = ensure(st), pm = E.promo; if (!pm) return { ok: false };
    var d = E.deals.filter(function (x) { return x.id === pm.d; })[0], P = st.player;
    E.promo = null; E.cdPromo = E.gi + CONFIG.PROMO_GAP;
    if (!d) return { ok: false };
    if (a === 'skip') { if (d.kind === 'shoe') E.rel[d.b].v -= 2; return { ok: true, text: 'You skipped it. They noticed.' }; }
    if ((P.energy || 0) < 15) { E.promo = pm; return { ok: false, text: 'Too tired. You need 15 energy.' }; }
    P.energy -= 15;
    E.gw = Math.min(GW_MAX, (E.gw || 0) + (d.kind === 'shoe' && d.b === 'boxis' ? 4 : 3));   // v31.1: showing up for sponsors and the community builds your image
    var shoe = d.kind === 'shoe', k = shoe ? 0.012 + R(E) * 0.018 : 0.004 + R(E) * 0.006, f0 = Math.round(P.fans || 0);
    P.fans = Math.round(f0 * (1 + k)); if (shoe) P.fame = Math.min(100, (P.fame || 0) + 1);
    if (shoe) E.rel[d.b].v = Math.min(90, E.rel[d.b].v + 4);
    log(st, { k: 'promo', b: d.b, co: d.co, pk: pm.k });
    return { ok: true, fans: P.fans - f0, text: '+' + (P.fans - f0).toLocaleString('en-US') + ' fans' + (shoe ? ', fame +1' : '') };
  }

  // ------------------------------------------------------------------ v32 THE REST OF THE LEAGUE (Shine)
  // "Teams and sponsors should be reaching out to all players that pass the threshold, not just you. I don't want the
  // league to revolve around the player." Every player in the league has a following (the same number Tweeter shows on
  // his account), a public image, and the same three shoe brands and the same city companies come for him once he
  // clears the same lines you have to clear (CONFIG.SHOE_FANS by his team's market, CONFIG.SHOE_IMAGE, LOCAL_MIN_FANS
  // and each company's interest). They negotiate through an agent, off screen: some sign, some extend, some switch brands
  // when the money is better, some say no, and a bidding war can start. Tweeter reports it (tweeter-src/04b-endorse.js).
  // Kept small in the save (st.end.lg):
  //   f   { pid: fans }                                   everybody's following (grows and shrinks with his play)
  //   s   { pid: [brand, $K a year, start, end, sig] }    shoe deals (sig: signature-shoe model number, 0 = none)
  //   c   { companyId: [[pid, $K a year, end], ...] }     local deals (a company has up to LG_LOCAL_SLOTS faces at once)
  //   d   { pid: [brand, season] }                        the last brand he turned down (it waits until next season)
  //   cd  { pid: gi }                                     no new shoe approach until then
  //   n   the night last processed, s0 the season last turned over
  // and st.end.lgl, the list of what happened for Tweeter (newest last, the last 60).
  var LG_LOCAL_SLOTS = 2, LG_LOG = 60, FAN_CAP = 25000000;
  function lgMem(st) {
    var E = ensure(st);
    if (!E.lg || E.lg.v !== 1) E.lg = { v: 1, f: {}, s: {}, c: {}, d: {}, cd: {}, n: null, s0: st.season, init: 0 };
    if (!E.lgl) E.lgl = [];
    if (!E.lg.init && st.league) { lgInit(st, E.lg); lgAthletes(st, E.lg, 0); }
    else if (!E.lg.ath && st.league) lgAthletes(st, E.lg, 1);
    return E.lg;
  }
  function lgLog(st, e) {
    var E = ensure(st); e.s = st.season; e.gi = E.gi; e.tw = 0;
    E.lgl.push(e); if (E.lgl.length > LG_LOG) E.lgl.splice(0, E.lgl.length - LG_LOG);
  }
  function lgPlayers(st) {
    var out = [];
    (st.league && st.league.teams || []).forEach(function (t) { t.roster.forEach(function (p) { if (p && !p.isMe && p.id != null) out.push({ p: p, t: t }); }); });
    return out;
  }
  // the following a player starts from: the number his Tweeter account always showed (tweeter.js playerFol)
  function baseFans(p) {
    return p.superstar ? 2800000 + (hash(p.id) % 900) * 9000 : p.star ? 420000 + (hash(p.id) % 900) * 1500 : 15000 + Math.pow(Math.max(0, (p.ovr || 60) - 55), 2) * 900;
  }
  function npcHonor(p) { return clamp((p.as || 0) * 2.5 + (p.rings || 0) * 4, 0, 20); }
  function npcAvg(st, p) { var S = SimM(); try { return S && S.seasonAvg ? S.seasonAvg(st, p) : null; } catch (e) { return null; } }
  // where his following is heading: how good he is, what he has won, and how this season is going
  function fanTarget(st, p) {
    var a = npcAvg(st, p), form = a && a.g >= 4 ? 1 + clamp((a.pts - 14) / 40, -0.15, 0.25) : 1;
    return clamp(baseFans(p) * Math.min(2.2, 1 + 0.15 * Math.min(10, p.as || 0) + 0.25 * Math.min(5, p.rings || 0)) * form, 3000, FAN_CAP);
  }
  function fansOf(st, p) {
    if (!p) return 0;
    if (p.isMe || p.id === 'me') return Math.round(+st.player.fans || 0);
    var L = lgMem(st), f = L.f[p.id];
    if (f == null) f = L.f[p.id] = Math.round(fanTarget(st, p) / 100) * 100;
    return f;
  }
  // public image: the same parts as yours (compassion, honors, goodwill), with years in the league and his local deals
  // standing in for the promo days and community work you do yourself
  function npcImage(st, p) {
    var c = p.traits && p.traits.compassion != null ? +p.traits.compassion : 50, gw = Math.min(8, (p.exp || 0) * 0.8);
    if (st) { var L = st.end && st.end.lg; if (L && L.c) Object.keys(L.c).forEach(function (cid) { L.c[cid].forEach(function (h) { if (h[0] === p.id) gw += 2; }); }); }
    return clamp(64 + (c - 50) * 0.35 + npcHonor(p) * 0.6 + Math.min(14, gw), 0, 100);
  }
  // the same numbers profile() keeps for you, read from what the league keeps on him
  function npcProfile(st, p, t) {
    var fans = fansOf(st, p), honor = npcHonor(p), a = npcAvg(st, p), ovr = p.ovr || 60;
    var fansPart = clamp((Math.log(Math.max(fans, 1000)) / Math.LN10 - 4) * 20, 0, 62);
    var ppg = a && a.g >= 3 ? a.pts : clamp(6 + (ovr - 60) * 0.55, 2, 30);
    var tr = function (k) { return p.traits && p.traits[k] != null ? +p.traits[k] : 50; };
    var yrsTeam = (Array.isArray(p.cx) ? p.cx : []).filter(function (h) { return h && h.t === t.id; }).length;
    var buzz = clamp(fansPart + (p.superstar ? 16 : p.star ? 7 : 0) + honor, 0, 100);
    return { fans: fans, fame: 0, buzz: Math.round(buzz), perf: Math.round(clamp(clamp((ovr - 55) * 2.2, 0, 90) + (a && a.g >= 3 ? clamp((ppg - 10) * 0.8, -8, 14) : 0), 0, 100)),
      youth: Math.round(clamp((26 - (p.age || 26)) * 9, 0, 60)), image: Math.round(npcImage(st, p)), pers: Math.round(clamp(fansPart * 0.6 + (p.superstar ? 10 : 0), 0, 100)),
      local: Math.round(clamp(10 + yrsTeam * 14, 0, 100)), steady: Math.round(clamp(50 + (ovr - 60), 0, 100)), honor: honor, hustle: tr('hustle'), comp: tr('composure'),
      compassion: tr('compassion'), asAll: p.as || 0, rings: p.rings || 0, yrsTeam: yrsTeam, ovr: ovr, ppg: ppg, age: p.age || 26, haters: 0, market: marketOf(st, t), growth: 1 };
  }
  function npcShoeValue(b, pr) { return valueCore(b, pr, 1); }
  // who he is online (tweeter.js pStyle: the same seven voices) decides which brand feels like him when the money is close:
  // the loud and the emoji posters want Swish, the grinders and the quiet ones The Vest, the humble ones Boxi's
  var STY = ['grind', 'emoji', 'cryptic', 'funny', 'humble', 'loud', 'quiet'];
  var STY_FIT = { swish: { loud: 1.18, emoji: 1.12, funny: 1.06 }, vest: { grind: 1.15, quiet: 1.1, cryptic: 1.06 }, boxis: { humble: 1.15, funny: 1.05, quiet: 1.04 } };
  function styFit(p, b) { var k = STY[hash(p.id + ':sty') % STY.length]; return (STY_FIT[b] && STY_FIT[b][k]) || 1; }
  function shoeElig2(st, pr, b) { return pr.fans >= shoeThreshold(st, b, pr.market) && pr.image >= shoeImage(b); }

  // the league as it is on day one: the established names already wear somebody's shoes, the city companies already
  // have a face or two. Nothing here is news (it is not logged).
  function lgInit(st, L) {
    L.init = 1; L.ath = 1;
    var E = st.end, r0 = E.r, all = lgPlayers(st);
    E.r = hash('lg-init:' + (st.player && st.player.name) + ':' + st.season);
    all.sort(function (a, b) { return (b.p.ovr || 0) - (a.p.ovr || 0); });
    all.forEach(function (x, i) {
      var pr = npcProfile(st, x.p, x.t), el = SHOE_IDS.filter(function (b) { return shoeElig2(st, pr, b); });
      if (!el.length) return;
      var pref = brandOf(st, x.p, i), b = pickW(E, el, function (k) { var w = k === homeBrand(pr.market) ? 3 : 1; if (k === 'swish') w *= 3 * (1 + pr.buzz / 60); if (k === pref) w *= 1.5; return w * Math.pow(styFit(x.p, k), 6); });   // the flashiest brand gets to the biggest names first
      var B = SHOES[b], yrs = B.style.yrs[0] + (R(E) < 0.5 ? 0 : 1), left = 1 + Math.floor(R(E) * yrs), start = st.season - (yrs - left);
      var amt = round50(npcShoeValue(b, pr).v * (B.style.first + (B.style.ceil - B.style.first) * (0.3 + R(E) * 0.5)));
      L.s[x.p.id] = [b, amt, start, start + yrs - 1, pr.buzz >= CONFIG.SIG_BUZZ + 6 && (x.p.as || 0) >= 2 ? 1 + Math.max(0, st.season - start) : 0];
    });
    (st.league.teams || []).forEach(function (t) {
      companies(st, t.id).forEach(function (co) {
        if (!co || co.shoe || R(E) < 0.35) return;
        var c = lgCands(st, co, t, L, {})[0]; if (!c) return;
        var yrs = 1 + Math.floor(R(E) * 3);
        L.c[co.id] = [[c.p.id, round50(localValue(st, co, c.pr, c.li.sc)), st.season + Math.floor(R(E) * yrs)]];
      });
    });
    E.r = r0 == null ? E.r : r0;
  }
  // v82 the players each brand signed by name (01-data.js ATHLETES), once per career. news: an older save hears about it
  // on Tweeter when a player who had no shoe deal signs. Anybody no longer in the league is skipped.
  function lgAthletes(st, L, news) {
    L.ath = 1;
    var all = lgPlayers(st);
    Object.keys(ATHLETES).forEach(function (b) {
      ATHLETES[b].forEach(function (a) {
        var x = all.filter(function (q) { return q.p.name === a.name; })[0], cur = x && L.s[x.p.id];
        if (!x || (cur && cur[0] === b && !cur[5])) return;
        var pr = npcProfile(st, x.p, x.t), B = SHOES[b], amt = Math.max(cur ? cur[1] : 0, round50(npcShoeValue(b, pr).v * (B.style.first + B.style.ceil) / 2));
        L.s[x.p.id] = [b, amt, st.season, st.season + a.yrs - 1, a.sig || 0];
        if (news && !cur) lgLog(st, { k: 'shoe', pid: x.p.id, n: x.p.name, tid: x.t.id, b: b, b0: null, war: null, amt: amt, yrs: a.yrs, fans: pr.fans });
      });
    });
  }
  // a city company's choice of face: the eligible players on the city's team, best fit first
  function lgCands(st, co, t, L, inds) {
    var held = L.c[co.id] || [], out = [];
    t.roster.forEach(function (p) {
      if (!p || p.isMe) return;
      if (held.some(function (h) { return h[0] === p.id; })) return;
      if (inds[p.id] && inds[p.id][co.ind]) return;   // one company per industry, the same rule you have
      if (inds[p.id] && inds[p.id].n >= CONFIG.MAX_LOCAL) return;
      var pr = npcProfile(st, p, t), li = localInterest(st, co, pr);
      if (li.ok) out.push({ p: p, pr: pr, li: li });
    });
    return out.sort(function (a, b) { return b.li.sc - a.li.sc; });
  }
  function lgInds(st, L) {
    var m = {};
    Object.keys(L.c).forEach(function (cid) { var co = coById(st, cid); if (!co) return; L.c[cid].forEach(function (h) { var x = m[h[0]] = m[h[0]] || { n: 0 }; x[co.ind] = 1; x.n++; }); });
    return m;
  }
  function findNPC(st, pid) {
    var T = st.league && st.league.teams || [];
    for (var i = 0; i < T.length; i++) for (var j = 0; j < T[i].roster.length; j++) if (T[i].roster[j].id === pid) return { p: T[i].roster[j], t: T[i] };
    return null;
  }

  // ---- every game night (afterGame calls this once per night, sat-out games included)
  function lgNight(st, night) {
    var L = lgMem(st), E = ensure(st);
    if (!night || L.n === night.key) return;
    L.n = night.key;
    lgSeason(st, L);
    var byTeam = {};
    [night.my].concat(night.games || []).forEach(function (g) { if (!g) return; byTeam[g.a] = { o: g.b, us: g.sa, them: g.sb }; byTeam[g.b] = { o: g.a, us: g.sb, them: g.sa }; });
    var all = lgPlayers(st);
    // followings move with the night: big games, triple-doubles, winning, and slowly toward what his career says he is
    all.forEach(function (x) {
      var p = x.p, f = fansOf(st, p), g = byTeam[x.t.id], gl = p.gl && p.gl[0], k = 0;
      var played = g && gl && gl[0] === st.season && gl[2] === g.o && gl[5] === g.us && gl[6] === g.them && gl[7];
      if (played) {
        var pts = gl[10], reb = gl[12], ast = gl[13];
        k += pts >= 40 ? 0.03 : pts >= 30 ? 0.015 : pts >= 20 ? 0.004 : 0;
        if (pts >= 10 && reb >= 10 && ast >= 10) k += 0.015;
        k += g.us > g.them ? 0.002 : -0.001;
      }
      var tg = fanTarget(st, p);
      f = f + ((tg - f) * 0.04 + f * k) * pace(st);
      L.f[p.id] = Math.round(clamp(f, 3000, FAN_CAP) / 100) * 100;
    });
    if (st.phase === 'offseason') return;
    // shoe brands: the same lines, the same 40% a night once he clears one, the same gap between approaches
    all.forEach(function (x, i) {
      var p = x.p, cur = L.s[p.id];
      if (cur && cur[3] > st.season) { lgSig(st, L, x, cur); return; }   // locked in until his deal's final season
      if (L.cd[p.id] != null && E.gi < L.cd[p.id]) return;
      if (fansOf(st, p) < 1500000) return;   // nobody under every brand's lowest line: skip the work
      var pr = npcProfile(st, p, x.t), dn = L.d[p.id];
      var el = SHOE_IDS.filter(function (b) { return shoeElig2(st, pr, b) && !(dn && dn[0] === b && dn[1] >= st.season); });
      if (!el.length || R(E) >= CONFIG.SHOE_CHANCE * pace(st)) return;
      lgShoe(st, L, x, pr, el, cur);
    });
    // city companies: each one with a free slot may call the player in town who fits it best
    var inds = null;
    (st.league.teams || []).forEach(function (t) {
      companies(st, t.id).forEach(function (co) {
        if (!co || co.shoe) return;
        var held = L.c[co.id] || [];
        if (held.length >= LG_LOCAL_SLOTS || R(E) >= CONFIG.LOCAL_CHANCE * 0.5 * pace(st)) return;
        inds = inds || lgInds(st, L);
        var c = lgCands(st, co, t, L, inds)[0]; if (!c) return;
        if (R(E) < 0.12) { lgLog(st, { k: 'ldecline', pid: c.p.id, n: c.p.name, tid: t.id, co: co.id }); return; }
        var yrs = co.prestige >= 3 ? 2 + (R(E) < 0.5 ? 1 : 0) : 1 + Math.floor(R(E) * 3), amt = round50(localValue(st, co, c.pr, c.li.sc) * (0.85 + R(E) * 0.27));
        held.push([c.p.id, amt, st.season + yrs - 1]); L.c[co.id] = held;
        var m = inds[c.p.id] = inds[c.p.id] || { n: 0 }; m[co.ind] = 1; m.n++;
        lgLog(st, { k: 'local', pid: c.p.id, n: c.p.name, tid: t.id, co: co.id, amt: amt, yrs: yrs, fans: c.pr.fans });
      });
    });
  }
  // one brand comes calling; his agent works it like you would: a better number wins, loyalty counts, some say no
  function lgShoe(st, L, x, pr, el, cur) {
    var E = ensure(st), p = x.p, home = homeBrand(pr.market);
    var b = pickW(E, el, function (k) { var w = k === home ? 3 : 1; if (k === 'swish') w *= 1 + pr.buzz / 60; if (cur && cur[0] === k) w *= 2.5; return w; });
    L.cd[p.id] = E.gi + CONFIG.SHOE_GAP;
    var bid = function (k) {
      var B = SHOES[k], ext = !!(cur && cur[0] === k), loyal = ext ? 1 + 0.04 * Math.min(5, st.season - cur[2] + 1) : 1;
      return round50(npcShoeValue(k, pr).v * loyal * (B.style.first + (B.style.ceil - B.style.first) * (0.35 + R(E) * 0.55)));
    };
    var amt = bid(b), win = b, war = null;
    // a second brand hears about it
    var rivals = el.filter(function (k) { return k !== b; });
    if (rivals.length && R(E) < 0.35) {
      var b2 = rivals[Math.floor(R(E) * rivals.length)], a2 = bid(b2);
      war = b2; lgLog(st, { k: 'war', pid: p.id, n: p.name, tid: x.t.id, b: b, b2: b2 });
      if (a2 * styFit(p, b2) * (b2 === home ? 1.05 : 1) > amt * styFit(p, b) * (b === home ? 1.05 : 1)) { win = b2; amt = a2; }
    }
    var B = SHOES[win], yrs = B.style.yrs[0] + (R(E) < 0.5 ? 0 : 1);
    if (cur && cur[0] !== win && amt * styFit(p, win) < annualLg(cur, st.season) * styFit(p, cur[0]) * 1.1 && R(E) < 0.75) {   // not enough to leave the brand he's in
      L.d[p.id] = [win, st.season]; lgLog(st, { k: 'decline', pid: p.id, n: p.name, tid: x.t.id, b: win, cur: cur[0] }); return;
    }
    if (!cur && R(E) < 0.12) {   // holding out for something bigger
      L.d[p.id] = [win, st.season]; lgLog(st, { k: 'decline', pid: p.id, n: p.name, tid: x.t.id, b: win }); return;
    }
    var kind = cur ? (cur[0] === win ? 'ext' : 'switch') : 'shoe', d;
    if (kind === 'ext') d = [win, Math.max(amt, cur[1]), cur[2], cur[3] + yrs, cur[4] || 0];
    else if (kind === 'switch') d = [win, amt, cur[3] + 1, cur[3] + yrs, 0, cur[0], cur[3]];   // [5], [6]: the brand he wears until then
    else d = [win, amt, st.season, st.season + yrs - 1, 0];
    L.s[p.id] = d;
    lgLog(st, { k: kind, pid: p.id, n: p.name, tid: x.t.id, b: win, b0: cur ? cur[0] : null, war: war, amt: amt, yrs: yrs, fans: pr.fans });
  }
  function annualLg(d, s) { var a = d[1]; if (d[4]) a *= 1.2; return round50(a); }
  // a star in a brand's shoes long enough gets his own
  function lgSig(st, L, x, cur) {
    var E = ensure(st); if (cur[4] || cur[5] || st.season - cur[2] < 1) return;
    var pr = npcProfile(st, x.p, x.t);
    if (pr.buzz < CONFIG.SIG_BUZZ || !(x.p.as >= 2 || x.p.superstar) || R(E) >= CONFIG.SIG_CHANCE * 0.08 * pace(st)) return;
    cur[4] = 1;
    var n = sigName(cur[0], x.p);
    lgLog(st, { k: 'sig', pid: x.p.id, n: x.p.name, tid: x.t.id, b: cur[0], name: n.full, short: n.name });
  }
  // the season turning: deals run out, signature shoes get a new model, players who left the league leave the books
  function lgSeason(st, L) {
    if (L.s0 === st.season) return;
    var s = st.season, alive = {};
    lgPlayers(st).forEach(function (x) { alive[x.p.id] = x; });
    try { var F = st.fo, fa = F && (F.fa || F.pool || []); (Array.isArray(fa) ? fa : []).forEach(function (q) { if (q && q.id != null && !alive[q.id]) alive[q.id] = { p: q, t: null }; }); } catch (e) { /* no pool */ }
    Object.keys(L.s).forEach(function (pid) {
      var d = L.s[pid];
      if (d[5] && d[2] <= s) { d.length = 5; }   // the old brand's deal is over, the new one starts
      if (!alive[pid] || d[3] < s) {
        if (alive[pid] && alive[pid].t && d[3] === s - 1) lgLog(st, { k: 'end', pid: pid, n: alive[pid].p.name, tid: alive[pid].t.id, b: d[0] });
        delete L.s[pid]; return;
      }
      if (d[4] && d[2] < s) d[4]++;
    });
    Object.keys(L.c).forEach(function (cid) { L.c[cid] = L.c[cid].filter(function (h) { return alive[h[0]] && h[2] >= s; }); if (!L.c[cid].length) delete L.c[cid]; });
    Object.keys(L.f).forEach(function (pid) { if (!alive[pid]) delete L.f[pid]; });
    Object.keys(L.d).forEach(function (pid) { if (L.d[pid][1] < s - 1) delete L.d[pid]; });
    L.cd = {};
    L.s0 = s;
  }
  // what the business screen and Tweeter ask about another player
  function lgDeal(st, pid) {
    var L = lgMem(st), d = L.s[pid]; if (!d) return null;
    var now = d[5] && d[2] > st.season ? { b: d[5], end: d[6], next: d[0] } : null;
    return { b: now ? now.b : d[0], amt: annualLg(d, st.season), start: d[2], end: now ? now.end : d[3], sig: d[4] ? { model: d[4], name: sigName(d[0], findNPC(st, pid) ? findNPC(st, pid).p : { name: '' }).full } : null, next: now ? now.next : null };
  }
  function lgLocals(st, pid) {
    var L = lgMem(st), out = [];
    Object.keys(L.c).forEach(function (cid) { L.c[cid].forEach(function (h) { if (h[0] === pid) out.push({ co: cid, amt: h[1], end: h[2] }); }); });
    return out;
  }
  function lgFaces(st, cid) {
    var L = lgMem(st);
    return (L.c[cid] || []).map(function (h) { var x = findNPC(st, h[0]); return x ? { pid: h[0], name: x.p.name, tid: x.t.id, amt: h[1], end: h[2] } : null; }).filter(Boolean);
  }

  // ------------------------------------------------------------------ the people: what they say
  // {amt} a year, {yrs} years, {name} your name, {n} seasons together, {rival} the other company
  var LINES = {
    swish: {
      intro: ['Yeah. It\'s me. Chip Montclair, Swish. Don\'t get up. Actually, get up. I want to see the whole fit.', 'Surprise! Chip Montclair, Swish. I don\'t knock on doors. Doors open for me. This one took a second.'],
      young: ['{first}. I\'ve seen the clips. The numbers are going up and to the right. You\'re about to be famous, and it\'s going to be in my shoes.'],
      star: ['You know who I am. I know who you are. Let\'s make the whole planet know who WE are.'],
      war: ['I heard {rival} came by. Cute. Let\'s talk about a real offer.'],
      ext: ['Contract\'s almost up, superstar. Nobody walks out of this building in somebody else\'s shoes.'],
      again: ['You turned me down last time. Bold. I respect bold. I wrote it down, but I respect it.'],
      agree: ['Done. Love it. I\'m already picturing the billboard.', 'Yes. YES. Somebody get me a pen. A gold one.'],
      move: ['Okay, okay. You\'re making me work. {amt}. That\'s a real number.', 'Fine. {amt}. Don\'t tell the other guys I go this high.'],
      firm: ['Easy. That\'s a lot of zeros, even for us. {amt}, and I\'m being generous.'],
      final: ['Final offer. {amt}. After this I go sign somebody with worse handles.'],
      walk: ['Wow. Okay. Swish doesn\'t chase. Good luck out there.'],
      insult: ['Ha! No. That number is funny. Try one that isn\'t.', 'I laughed. Out loud. Try again.'],
      short: ['{yrs}? I don\'t do flings.'], long: ['{yrs} years? I don\'t even know what shoes look like in {yrs} years.'],
      leave: ['Take a minute. Not too long. I\'ve got a car running.'], sign: ['Welcome to Swish. Your life is about to get a lot louder.'],
      decline: ['...You\'re serious. Okay. The door you just closed? It was gold.'], table: ['Sleep on it. Dream about me. Not in a weird way.'],
      sig: ['Close your eyes. No, open them. Okay, look at this. Your name. On a shoe. In every mall in the league.']
    },
    vest: {
      intro: ['Victor Kessler. The Vest. I don\'t make house calls. I made one tonight. Sit down.', 'Victor Kessler, The Vest. I\'ll be brief, because both of our time is expensive.'],
      young: ['You\'re young. You work. We noticed both. We build shoes for people who show up every night.'],
      star: ['You\'ve been one of the most dependable players in this league. We\'d like our name next to that.'],
      war: ['I\'m aware {rival} has made you an offer. I\'m not here to entertain you. I\'m here to make a better one.'],
      ext: ['Your contract with us ends this season. I\'d like to discuss the next one before anyone else does.'],
      again: ['You declined us before. I don\'t take it personally. I take it into account.'],
      agree: ['Agreed. My people will send the paperwork tonight.'], move: ['{amt}. That is a considered number.', 'We can go to {amt}. Don\'t mistake that for softness.'],
      firm: ['We pay for performance. {amt} is what performance is worth today.'], final: ['This is our final position. {amt}. I won\'t repeat it.'],
      walk: ['Then we\'re done here. Good night.'], insult: ['Don\'t waste my time.', 'No.'],
      short: ['We don\'t do short-term. Three years minimum.'], long: ['Longer is fine. Longer is what we like.'],
      leave: ['Take the night. The offer has a shelf life.'], sign: ['Welcome to The Vest. Now go earn it.'],
      decline: ['Understood. We\'ll be watching.'], table: ['Fine. Don\'t take too long. I don\'t.'],
      sig: ['We don\'t do this often. We\'ve done it three times. This is the fourth. It\'s yours.']
    },
    boxis: {
      intro: ['Hi there! Ray Boxi. My dad started this company in our garage in 1964. I\'ve been watching you play, and I think you\'d fit right in with us.', 'Hey! Sorry to drop by so late. Ray Boxi, of Boxi\'s. I drove three hours to meet you, and it was worth it already.'],
      young: ['Look at you. I\'ve got a good feeling about you, and I\'ve been doing this a long time.'],
      star: ['I know the big companies have been calling. We\'re not big. But nobody will take care of you better.'],
      war: ['I hear {rival} came by. That\'s okay. I just wanted you to hear from us before you decide.'],
      ext: ['Can you believe it\'s been {n} seasons? I\'d love to keep this going. We\'re family now.'],
      again: ['I know it didn\'t work out last time. No hard feelings. The door\'s always open at Boxi\'s.'],
      agree: ['Yes! Oh, my dad would\'ve loved this. Deal.'], move: ['How about {amt}? I can stretch that far.', 'Tell you what: {amt}, and the raises stay in.'],
      firm: ['I want to be fair to you and fair to my people. {amt}.'], final: ['This is everything I\'ve got. {amt}. I mean that.'],
      walk: ['Ah, I understand. Maybe another time, okay? Take care of yourself.'], insult: ['Oh, gosh. That\'s a bit much for a family company.'],
      short: ['A short one? Sure, but I\'d love to grow this with you.'], long: ['Long-term? Now you\'re speaking my language.'],
      leave: ['Take all the time you need. Talk it over with your family.'], sign: ['Welcome to the Boxi\'s family. I\'m sending your mom a pair too.'],
      decline: ['That\'s okay. Really. Go get \'em out there.'], table: ['No rush at all. I\'m not going anywhere.'],
      sig: ['I had the guys in the shop make the first pair by hand. Same bench my dad used. It\'s got your name on it.']
    },
    local: {
      intro: ['Hi, this is {rep} from {co}. We\'d love you to be the face of {product}.', '{co} here. The whole team watches your games. We\'d like to work with you.'],
      agree: ['Wonderful! We\'ll get the posters printed.'], move: ['We could do {amt}. That\'s a stretch for us.'], firm: ['{amt} is about the top of our budget.'],
      final: ['{amt}. That\'s really all we have.'], walk: ['Okay. We understand. Good luck this season!'], insult: ['Oh. That\'s more than our whole marketing budget.'],
      short: ['We were hoping for a little longer.'], long: ['We\'re a small company. Let\'s start shorter.'],
      leave: ['Sure, think it over.'], sign: ['Welcome aboard! Come by any time, it\'s on the house.'], decline: ['No problem. Thanks for listening!'], table: ['Take your time!']
    }
  };
  var REP_FIRST = ['Linda', 'Marco', 'Denise', 'Tom', 'Priya', 'Gus', 'Carla', 'Hector', 'June', 'Walt', 'Sandy', 'Omar'];
  function linesFor(o) { return o.kind === 'shoe' ? LINES[o.b] : LINES.local; }
  function say(st, o, key, m) {
    var L = linesFor(o)[key] || LINES.local[key] || [''], E = ensure(st), co = o.co ? coById(st, o.co) : null, P = st.player;
    var mp = Object.assign({ first: String(P.name || '').split(' ')[0], name: P.name, amt: money(o.amt) + ' a year', yrs: o.yrs, n: o.seasons || 2,
      rival: o.war && o.war.length ? (SHOES[o.war[0]] || {}).full : 'another company', co: co ? co.name : '', product: co ? co.product.toLowerCase() : '',
      rep: REP_FIRST[hash(String(o.co)) % REP_FIRST.length] }, m || {});
    return fill(L[Math.floor(R(E) * L.length)], mp);
  }
  function introLine(st, o) {
    if (o.kind !== 'shoe') return say(st, o, 'intro');
    var k = o.ext ? 'ext' : o.war ? 'war' : o.again ? 'again' : o.star ? 'star' : o.young ? 'young' : 'intro';
    return say(st, o, k);
  }

  // ------------------------------------------------------------------ negotiating
  // counter(st, id, amt, yrs): the company answers. agree (sign at your terms), move (a better offer), firm (it barely
  // moves), final (its last offer), insult (no movement, patience lost), walk (it leaves; the offer is gone).
  function rivalBest(st, o) {
    var E = ensure(st), best = 0;
    E.offers.forEach(function (x) { if (x !== o && x.kind === o.kind && isOpen(x) && x.st !== 'new') best = Math.max(best, x.amt); });
    return best;
  }
  function counter(st, id, amt, yrs) {
    var E = ensure(st), o = find(E, id); if (!o || !isOpen(o)) return { ok: false };
    var S = o.kind === 'shoe' ? SHOES[o.b].style : { step: 0.6, insult: 1, agree: 0.5, minYrs: 1 };
    amt = round50(+amt || o.amt); yrs = clamp(Math.round(+yrs || o.yrs), 1, o.kind === 'shoe' ? 7 : 4);
    o.st = 'neg'; o.rounds++;
    var res = { ok: true }, yl = null;
    if (o.kind === 'shoe' && S.minYrs && yrs < S.minYrs) { yl = say(st, o, 'short', { yrs: yrs + (yrs === 1 ? ' year' : ' years') }); yrs = S.minYrs; }
    else if (o.kind === 'shoe') { var lo = S.yrs[0], hi = S.yrs[1]; if (yrs < lo) yl = say(st, o, 'short', { yrs: yrs === 1 ? 'One year' : yrs + ' years' }); else if (yrs > hi) yl = say(st, o, 'long', { yrs: yrs }); }
    else if (yrs > 3) { yl = say(st, o, 'long'); yrs = 3; }
    // a rival's number on the table pushes the ceiling (Swish most of all)
    var rb = rivalBest(st, o), push = rb > o.max ? Math.min(o.kind === 'shoe' && o.b === 'swish' ? 1.15 : 1.08, rb / o.max) : 1;
    var cap = round50(o.max * yrsFactor(o, yrs) * push);
    o.yrs = yrs;
    if (amt <= o.amt) { res.r = 'agree'; o.amt = amt; }
    else if (o.final) {
      if (amt > o.amt * 1.01) { res.r = 'walk'; }
      else { res.r = 'agree'; o.amt = amt; }
    } else if (amt <= cap) {
      if (amt <= o.amt * 1.04 || R(E) < S.agree) { res.r = 'agree'; o.amt = amt; }
      else { o.amt = round50(o.amt + (amt - o.amt) * S.step); o.pat--; res.r = 'move'; }
    } else if (amt <= cap * 1.15) {
      var nx = round50(o.amt + (cap - o.amt) * S.step); o.pat--;
      if (nx >= cap * 0.985 || o.pat <= 0) { o.amt = Math.min(cap, round50(Math.max(nx, cap * 0.97))); o.final = 1; res.r = 'final'; }
      else { var mv = nx - o.amt; o.amt = nx; res.r = mv < o.amt * 0.02 || amt > cap * 1.08 ? 'firm' : 'move'; }
    } else { o.pat -= S.insult; res.r = 'insult'; }
    if ((res.r === 'move' || res.r === 'firm' || res.r === 'insult') && o.pat <= 0) { o.amt = round50(Math.max(o.amt, cap * 0.97)); o.final = 1; res.r = res.r === 'insult' && o.kind === 'shoe' && o.b === 'swish' && o.rounds > 2 ? 'walk' : 'final'; }
    if (res.r === 'walk') { o.walked = 1; pull(st, o, 'withdrawn'); o.st = 'walked'; res.line = say(st, o, 'walk'); return res; }
    o.amt = Math.min(o.amt, cap);
    o.ask = { amt: amt, yrs: yrs };
    res.line = (yl ? yl + ' ' : '') + say(st, o, res.r === 'agree' ? 'agree' : res.r);
    o.line = res.line; o.mood = res.r;
    res.agreed = res.r === 'agree';
    if (res.agreed) o.agreed = 1;
    return res;
  }
  function sign(st, id) {
    var E = ensure(st), o = find(E, id); if (!o || !isOpen(o)) return { ok: false };
    var P = st.player, d = { id: 'd' + (E.nid++), kind: o.kind, b: o.b, co: o.co, amt: o.amt, yrs: o.yrs, esc: o.esc || 0, start: o.start, end: o.start + o.yrs - 1, signed: st.season, gi: E.gi, sigClause: o.sigClause || 0 };
    if (o.kind === 'shoe') {
      d.bonus = SHOES[o.b].bonus.map(function (x) { return x.slice(); });
      var cur = activeShoe(st);
      if (cur && cur.b === o.b) { d.start = st.phase === 'offseason' ? st.season + 1 : st.season; d.end = d.start + d.yrs - 1; cur.end = d.start - 1; cur.ended = 1; cur.repl = 1; if (cur.sig) d.sig = cur.sig; }
      else if (cur) { d.start = Math.max(d.start, cur.end + 1); d.end = d.start + d.yrs - 1; }
      E.offers.forEach(function (x) { if (x !== o && x.kind === 'shoe' && isOpen(x)) { x.st = 'off'; x.note = 'off the table: you signed with ' + SHOES[o.b].full; } });
      var r = E.rel[o.b]; r.v = Math.min(90, r.v + 20); r.signed++;
      P.fans = Math.round((P.fans || 0) * 1.02); P.fame = Math.min(100, (P.fame || 0) + 1);
      E.hist.push({ k: 'sign', b: o.b, amt: o.amt, yrs: o.yrs, s: st.season, ext: o.ext ? 1 : 0 });
      log(st, { k: 'sign', b: o.b, amt: o.amt, yrs: o.yrs, total: offerTotal(o), ext: o.ext ? 1 : 0, war: o.war, start: d.start });
    } else {
      P.fans = Math.round((P.fans || 0) * 1.005);
      E.hist.push({ k: 'lsign', co: o.co, amt: o.amt, yrs: o.yrs, s: st.season });
      log(st, { k: 'lsign', co: o.co, amt: o.amt, yrs: o.yrs });
    }
    E.deals.push(d); o.st = 'signed'; o.deal = d.id;
    if (E.pending && E.pending.id === o.id) E.pending = null;
    return { ok: true, deal: d, line: say(st, o, 'sign') };
  }
  function decline(st, id) {
    var E = ensure(st), o = find(E, id); if (!o || !isOpen(o)) return { ok: false };
    var pr = profile(st); o.st = 'declined';
    if (o.kind === 'shoe') { var r = E.rel[o.b]; r.v -= 12; r.decl++; r.dS = st.season; r.dB = pr.buzz; r.cd = E.gi + Math.round((o.b === 'vest' ? 24 : o.b === 'swish' ? 18 : 14) * (1 + 0.5 * (r.decl - 1))); log(st, { k: 'decline', b: o.b, amt: o.amt }); }
    else { var L = E.loc[o.co] = E.loc[o.co] || {}; L.dS = st.season; L.dB = pr.buzz; L.cd = E.gi + 16; }
    E.hist.push({ k: 'decline', b: o.b, co: o.co, s: st.season });
    if (E.pending && E.pending.id === o.id) E.pending = null;
    return { ok: true, line: say(st, o, 'decline') };
  }
  function table(st, id) {
    var E = ensure(st), o = find(E, id); if (!o || !isOpen(o)) return { ok: false };
    var w = o.kind === 'shoe' ? SHOES[o.b].style.win : 8;
    if (o.st === 'new') o.left = w;
    if (o.st === 'neg') o.left = Math.min(o.left, o.final ? 3 : o.kind === 'shoe' && o.b === 'swish' ? 4 : w);
    o.st = 'table';
    if (o.perf0 == null) o.perf0 = profile(st).perf;
    if (E.pending && E.pending.id === o.id) E.pending = null;
    if (o.kind === 'shoe') log(st, { k: 'table', b: o.b });
    return { ok: true, line: say(st, o, o.rounds ? 'leave' : 'table') };
  }

  // ------------------------------------------------------------------ views for the screens
  function offerView(st, o) {
    if (!o) return null;
    var co = o.kind === 'shoe' ? shoeCo(o.b) : coById(st, o.co), B = o.kind === 'shoe' ? SHOES[o.b] : null;
    var bon = B ? B.bonus.map(function (x) { return { k: x[0], lab: x[1], amt: round50(o.amt * x[2]) }; }) : [];
    var cap = round50(o.max * 1.3), S = B ? B.style : null;
    return { id: o.id, kind: o.kind, b: o.b, co: co, brand: B, amt: o.amt, yrs: o.yrs, total: offerTotal(o), esc: o.esc || 0, bonus: bon, st: o.st, left: o.left, start: o.start,
      thisSeason: o.start === st.season, war: (o.war || []).map(function (x) { return SHOES[x] ? SHOES[x].full : x; }), ext: !!o.ext, final: !!o.final, pat: Math.max(0, o.pat), patMax: S ? S.pat : 2,
      rounds: o.rounds, line: o.line, note: o.note || null, sigClause: !!o.sigClause, excl: o.kind === 'shoe', yrsPref: S ? S.yrs : [1, 3], minYrs: S && S.minYrs ? S.minYrs : 1,
      maxYrs: o.kind === 'shoe' ? 7 : 3, askMin: round50(o.amt * 0.8), askMax: Math.max(cap, round50(o.amt * 1.6)), intro: introLine(st, o), rival: rivalBest(st, o) || 0, pres: o.pres || null };
  }
  function dealView(st, d) {
    var co = d.kind === 'shoe' ? shoeCo(d.b) : coById(st, d.co), s = st.season, B = d.kind === 'shoe' ? SHOES[d.b] : null;
    return { id: d.id, kind: d.kind, b: d.b, co: co, brand: B, amt: annual(d, Math.max(s, d.start)), base: d.amt, yrs: d.yrs, start: d.start, end: d.end, left: Math.max(0, d.end - Math.max(s, d.start) + 1),
      future: d.start > s, final: d.end === s, esc: d.esc || 0, sig: d.sig || null, paid: Math.round(d.paid || 0), bonus: (d.bonus || []).map(function (x) { return { k: x[0], lab: x[1], amt: round50(annual(d, Math.max(s, d.start)) * x[2]) }; }) };
  }
  // the league's own stars already wear somebody's shoes (fixed per player, the biggest names in Swish)
  function brandOf(st, p, rank) {
    if (rank < 3) return 'swish';
    var u = (hash(p.id + ':shoe') % 1000) / 1000, f = p.flavor || '';
    if (/general|maestro|reaper|bully/.test(f)) u = u * 0.7 + 0.3;
    return u < 0.45 ? 'swish' : u < 0.75 ? 'vest' : 'boxis';
  }
  // v32: who actually wears it, from the league's real deals (endorse-src/025-league.js), biggest names first
  function brandRoster(st, b, n) {
    var all = [];
    lgMem(st);
    (st.league && st.league.teams || []).forEach(function (t) { t.roster.forEach(function (p) { if (!p || p.isMe) return; var d = lgDeal(st, p.id); if (d && d.b === b) all.push({ p: p, t: t, d: d }); }); });
    all.sort(function (a, c) { return (c.p.ovr || 0) - (a.p.ovr || 0); });
    // v52 (Shine): the whole list for the brand screen ("when you click the shoe brands it tells you who's signed to it")
    return all.slice(0, n || 3).map(function (x) { return { pid: x.p.id, name: x.p.name, nick: x.p.nickname || x.p.nick || null, tid: x.t.id, abbr: x.t.abbr || '', team: ((x.t.city || '') + ' ' + (x.t.name || '')).trim(), pos: x.p.pos || '',
      ovr: x.p.ovr, amt: x.d.amt || 0, end: x.d.end, sig: x.d.sig ? x.d.sig.name : null }; });
  }
  function view(st) {
    var E = ensure(st); tick(st);
    var pr = profile(st), P = st.player, t = myTeam(st), mk = marketOf(st, t), home = homeBrand(mk), s = st.season;
    var held = {}; E.deals.forEach(function (d) { if (!d.gone && d.end >= s) held[d.co || d.b] = d; });
    var open = {}; E.offers.forEach(function (o) { if (isOpen(o) && o.st !== 'new') open[o.co || o.b] = o; });
    var cos = companies(st).map(function (c) {
      var x = Object.assign({}, c), L = E.loc[c.id] || {};
      if (c.shoe) {
        var th = shoeThreshold(st, c.id, mk), r = E.rel[c.id];
        x.interest = held[c.id] ? 'Partner' : open[c.id] ? 'Offer out' : r.dS && !(s > r.dS || pr.buzz >= r.dB + 6) ? 'Cooling off' : pr.fans >= th && pr.image < shoeImage(c.id) ? 'Wary of your image' : pr.fans >= th ? 'Interested' : pr.fans >= th * 0.4 ? 'Watching' : 'Not yet';
        x.need = th;
      } else {
        var li = localInterest(st, c, pr);
        x.faces = lgFaces(st, c.id).map(function (f) { return f.name; });   // v32: who else in town is on their posters
        x.interest = held[c.id] ? 'Partner' : open[c.id] ? 'Offer out' : L.dS && !(s > L.dS || pr.buzz >= L.dB + 6) ? 'Cooling off' : !li.img ? 'Wary of your image' : li.ok ? 'Interested' : li.ratio >= 0.6 ? 'Watching' : 'Not yet';
        x.ratio = Math.min(1, li.ratio);
      }
      return x;
    });
    var shoes = SHOE_IDS.map(function (b) {
      var r = E.rel[b], B = SHOES[b];
      return { id: b, brand: B, rel: r.v, relWord: relWord(r.v), decl: r.decl, signed: r.signed, need: shoeThreshold(st, b, mk), home: b === home, athletes: brandRoster(st, b, 3), roster: brandRoster(st, b, 999), you: held[b] ? 1 : 0 };
    });
    return {
      pr: pr, buzzWord: buzzWord(pr.buzz), imageWord: imageWord(pr.image), market: mk, home: home, team: t,
      deals: E.deals.filter(function (d) { return !d.gone && d.end >= s; }).map(function (d) { return dealView(st, d); }),
      shoe: (function () { var d = activeShoe(st) || futureShoe(st); return d ? dealView(st, d) : null; })(),
      next: futureShoe(st) && activeShoe(st) ? dealView(st, futureShoe(st)) : null,
      offers: E.offers.filter(function (o) { return o.st === 'table' || o.st === 'neg'; }).map(function (o) { return offerView(st, o); }),
      companies: cos, shoes: shoes, earn: Math.round(E.earn), earnS: Math.round(E.es[s] || 0), promo: E.promo ? Object.assign({ deal: dealView(st, E.deals.filter(function (d) { return d.id === E.promo.d; })[0] || E.deals[0]) }, E.promo) : null,
      sigs: E.sigs.slice(), hist: E.hist.slice(-12).reverse(), pending: E.pending, note: E.note || null, lastBonus: E.lastBonus && E.lastBonus.s === s ? E.lastBonus : null,
      vibe: t && CITY[t.id] ? CITY[t.id].vibe : '', nextLine: nextLine(st, pr, mk)
    };
  }
  // the next fan line a shoe brand is waiting for (for the hint on the business screen)
  function nextLine(st, pr, mk) {
    var best = null;
    // v31.1: every brand's bar (fans for your market + the image it wants), and whether you clear it
    var needs = SHOE_IDS.map(function (b) { var th = shoeThreshold(st, b, mk), im = shoeImage(b); return { b: b, name: SHOES[b].full, fans: th, img: im, imgWord: im ? imageWord(im) : '', fansOk: pr.fans >= th, imgOk: pr.image >= im }; });
    needs.sort(function (x, y) { return x.fans - y.fans; });
    return { needs: needs, image: imageWord(pr.image), ready: needs.filter(function (n) { return n.fansOk && n.imgOk; }).map(function (n) { return n.name; }) };
  }
  function status(st) {
    var E = ensure(st), s = st.season;
    return { pending: E.pending, offers: E.offers.filter(function (o) { return o.st === 'table' || o.st === 'neg'; }).length, promo: !!E.promo,
      deals: E.deals.filter(function (d) { return !d.gone && d.start <= s && d.end >= s; }).length, shoe: activeShoe(st) ? activeShoe(st).b : null };
  }
  function pendingView(st) {
    var E = ensure(st), p = E.pending; if (!p) return null;
    if (p.k === 'sig') { var d = E.deals.filter(function (x) { return x.id === p.id; })[0]; if (!d) { E.pending = null; return null; } var n = sigName(d.b, st.player); return { k: 'sig', deal: dealView(st, d), name: n, line: say(st, { kind: 'shoe', b: d.b }, 'sig') }; }
    var o = find(E, p.id); if (!o || o.st !== 'new') { E.pending = null; return null; }
    return { k: p.k, offer: offerView(st, o) };
  }
  function act(st, id, a, arg) {
    arg = arg || {};
    if (a === 'counter') return counter(st, id, arg.amt, arg.yrs);
    if (a === 'accept') return sign(st, id);
    if (a === 'decline') return decline(st, id);
    if (a === 'table' || a === 'leave') return table(st, id);
    if (a === 'open') { var E = ensure(st), o = find(E, id); if (!o || !isOpen(o)) return { ok: false }; if (o.st === 'new' || o.st === 'table') o.st = 'neg'; if (E.pending && E.pending.id === id) E.pending = null; return { ok: true, view: offerView(st, o) }; }
    if (a === 'sig') return { ok: !!sigAccept(st, id) };
    return { ok: false };
  }
  function offer(st, id) { return offerView(st, find(ensure(st), id)); }
  function clearNote(st) { var E = ensure(st); E.note = null; }

  // ------------------------------------------------------------------ for the debug panel and tests: put a company at the door
  function force(st, b, kind) {
    var E = ensure(st), pr = profile(st);
    if (kind === 'sig') { var d = activeShoe(st); if (!d) return null; d.sig = null; E.pending = { id: d.id, k: 'sig', gi: E.gi }; return E.pending; }
    if (kind === 'local' || !SHOES[b]) {
      var cos = companies(st).filter(function (c) { return c && !c.shoe; }), co = b ? cos.filter(function (c) { return c.id === b; })[0] || cos[0] : cos[0];
      var o2 = makeLocalOffer(st, co, pr, localInterest(st, co, pr)); E.pending = { id: o2.id, k: 'local', gi: E.gi }; return E.pending;
    }
    E.offers.forEach(function (x) { if (x.kind === 'shoe' && x.b === b && isOpen(x)) x.st = 'off'; });
    var o = makeShoeOffer(st, b, pr); E.pending = { id: o.id, k: 'shoe', gi: E.gi }; return E.pending;
  }

  var Endorse = {
    CONFIG: CONFIG, SHOES: SHOES, SHOE_IDS: SHOE_IDS, CITY: CITY, IND: IND, TIER_N: TIER_N, LINES: LINES,
    ensure: ensure, afterGame: afterGame, tick: tick, view: view, status: status, pending: pendingView, offer: offer, act: act, promoAct: promoAct,
    companies: companies, companiesFor: companiesFor, coById: coById, profile: profile, shoeValue: shoeValue, homeBrand: homeBrand, buzzWord: buzzWord, money: money, moneyK: moneyK,
    brandRoster: brandRoster, fansOf: fansOf, lgDeal: lgDeal, lgLocals: lgLocals, lgFaces: lgFaces, lgMem: lgMem, npcProfile: npcProfile, sigName: sigName, clearNote: clearNote, force: force, payBonuses: payBonuses, activeShoe: activeShoe, annual: annual
  };
  if (isBrowser) window.HR.Endorse = Endorse;
  if (typeof module !== 'undefined' && module.exports) module.exports = Endorse;
})();
