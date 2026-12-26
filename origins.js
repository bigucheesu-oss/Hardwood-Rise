// Hardwood Rise — HR.Origins: where a player came from (contract v8). Every player in the league has an origin with a
// rarity. An origin nudges the three intangibles (Composure, Hustle, Compassion, 25-99, league average 50) and
// sometimes a few attribute ceilings ("potential"), and a couple add starting fame. The rules that use them live in
// sim.js. Plain data, no DOM. Also runs in Node via require().
if (typeof window !== 'undefined') { window.HR = window.HR || {}; }

(function () {
  'use strict';

  // The three intangibles. They are not part of the 1,040 attribute total and cannot be bought with skill points.
  var TRAITS = [
    { key: 'composure', label: 'Composure', short: 'COMP',
      desc: 'How a player handles pressure: clutch time (the last minutes of a close 4th quarter) and the playoffs. High composure makes shots and stops more often when it matters; low composure shrinks under the lights.' },
    { key: 'hustle', label: 'Hustle', short: 'HUST',
      desc: 'How hard a player chases loose balls and crashes the boards. More offensive rebounds, more saved possessions, more 50/50 balls won.' },
    { key: 'compassion', label: 'Compassion', short: 'CMPS',
      desc: 'Pure love for the game. Pushes through tiredness and through nerves when composure runs low, and keeps a player in his prime longer: the decline starts somewhere from 32 to 36, later for the ones who still love it. All-Star and All-League seasons feed it a little, a title more, a Finals MVP or an MVP the most. Losing seasons and missed playoffs wear it down. The drawback: in big moments a high-compassion player gets tunnel vision, looks for his own shot and takes riskier ones.' }
  ];

  // Rarity tiers. p = chance that one roll lands in the tier (they add up to 1). Inside a tier every origin has the
  // same weight (Normal excepted), so each origin is less likely than every origin of the tier below it:
  // Normal 40% · other Commons 5% each · Uncommon 3.6% each · Rare 1% each · Epic 0.6% each · Legendary 0.2% each.
  var RARITIES = [
    { id: 'common', label: 'Common', p: 0.60, color: '#b8b3dd' },
    { id: 'uncommon', label: 'Uncommon', p: 0.288, color: '#2ec4b6' },
    { id: 'rare', label: 'Rare', p: 0.09, color: '#3a8df0' },
    { id: 'epic', label: 'Epic', p: 0.018, color: '#b48cff' },
    { id: 'legendary', label: 'Legendary', p: 0.004, color: '#ffd23f' }
  ];

  // w = weight inside its tier. t = intangibles (points on the 25-99 scale). caps = attribute ceilings (points).
  // fame = starting fame for YOUR player. neg = an origin with only downsides.
  // loy = Loyalty (v117, loyalty.js): how he feels about staying in one place, in points on the same 25-99 scale.
  // long = longevity (v75): how the body holds up, in the same points as Compassion. It only counts for WHEN the decline
  // starts (sim.js, declineOdds): fresh legs and a looked-after body buy time, early mileage and old injuries cost it.
  var LIST = [
    // ---------------------------------------------------------------- COMMON
    { id: 'normal', name: 'Normal', rarity: 'common', w: 100,   // 0.60 x 100/150 = exactly 40% of all rolls
      desc: 'Nothing special. Got drafted through the usual hard work: early mornings, summer camps and a lot of gym time.' },
    { id: 'college4', name: 'Four-Year College', rarity: 'common', w: 12.5,
      desc: 'Stayed in school all four years and played in front of 15,000 screaming students. Big crowds do not faze him.',
      t: { composure: 5, compassion: -2 }, caps: { mid: 2 }, loy: 5 },
    { id: 'oneanddone', name: 'One-and-Done', rarity: 'common', w: 12.5,
      desc: 'One season of college, then straight to the draft. Raw, but the upside is real.',
      t: { composure: -4, compassion: 2 }, caps: { dunk: 2, layup: 2 }, loy: -5 },
    { id: 'smalltown', name: 'Small-Town Hero', rarity: 'common', w: 12.5,
      desc: 'Biggest name in a town of 900 people. The whole town drives in for his games.',
      t: { hustle: 4, compassion: 3, composure: -3 }, loy: 8 },
    { id: 'latebloomer', name: 'Late Bloomer', rarity: 'common', w: 12.5,
      desc: 'Cut from his high school team twice. Grew six inches at 17 and never looked back.',
      t: { compassion: 5, hustle: 2, composure: -2 }, long: 4, loy: 6 },

    // ---------------------------------------------------------------- UNCOMMON
    { id: 'liga', name: 'Liga', rarity: 'uncommon', w: 10,
      desc: 'Turned pro in a European league at 16, fighting grown men for minutes. Heard this league is a cakewalk.',
      t: { composure: 8, hustle: -4, compassion: -3 }, caps: { pass: 3, mid: 2 }, long: -4, loy: -4 },
    { id: 'streetballer', name: 'Streetballer', rarity: 'uncommon', w: 10,
      desc: 'Grew up and shined on the blacktop. Handles first, questions later.',
      t: { composure: 4 }, caps: { dribble: 5, layup: 2, perD: -2 } },
    { id: 'gymrat', name: 'Gym Rat', rarity: 'uncommon', w: 10,
      desc: 'First one in, last one out. The janitor gave him his own key.',
      t: { hustle: 5, compassion: 4 }, caps: { three: 2, ft: 2 }, long: 4 },
    { id: 'hoopfamily', name: 'Basketball Family', rarity: 'uncommon', w: 10,
      desc: 'Dad played pro overseas, mom starred in college. He could shoot before he could ride a bike.',
      t: { composure: 4, hustle: -3 }, caps: { three: 3, ft: 2, pass: 1 }, loy: 3 },
    { id: 'juco', name: 'JUCO Grinder', rarity: 'uncommon', w: 10,
      desc: 'Two years at a junior college, riding a bus to every gym in the state, before a big school finally called.',
      t: { hustle: 6, compassion: 4, composure: -2 }, loy: -3 },
    { id: 'football', name: 'Football Convert', rarity: 'uncommon', w: 10,
      desc: 'A star linebacker until the basketball coach saw him jump. Still plays like he is wearing pads.',
      t: { hustle: 7, composure: -2 }, caps: { reb: 3, dunk: 3, intD: 2, ft: -3, dribble: -2 }, long: -4 },
    { id: 'prep', name: 'Prep School Star', rarity: 'uncommon', w: 10,
      desc: 'Played for a national prep powerhouse on TV every week. Polished, but he has never had to fight for a spot.',
      t: { composure: 6, hustle: -4 }, caps: { pass: 2, mid: 2 }, loy: -4 },
    { id: 'armybrat', name: 'Army Brat', rarity: 'uncommon', w: 10,
      desc: 'New base, new school, new team every two years. Learned to win a spot wherever he landed.',
      t: { hustle: 5, composure: 3 }, caps: { perD: 2 }, loy: -5 },

    // ---------------------------------------------------------------- RARE
    { id: 'tournament', name: 'Tournament Legend', rarity: 'rare', w: 10,
      desc: 'Hit four game-winners in one college tournament run. He lives for the last shot.',
      t: { composure: 12, compassion: 3, hustle: -2 } },
    { id: 'undrafted', name: 'Undrafted Chip', rarity: 'rare', w: 10,
      desc: 'Went undrafted. He can still name all 60 players picked ahead of him.',
      t: { compassion: 10, hustle: 7, composure: -2 }, loy: 9 },
    { id: 'coachskid', name: 'Coach\'s Kid', rarity: 'rare', w: 10,
      desc: 'Grew up on the sideline with a clipboard. Sees the play before it happens.',
      t: { composure: 5 }, caps: { pass: 4, steal: 2, dunk: -3 } },
    { id: 'mixtape', name: 'Viral Mixtape', rarity: 'rare', w: 10,
      desc: 'His highlight videos have millions of views. Nobody has ever seen him play defence.',
      t: { composure: -6, hustle: -5 }, caps: { dribble: 3, dunk: 3, perD: -2 }, fame: 10, loy: -6 },
    { id: 'comeback', name: 'Comeback Kid', rarity: 'rare', w: 10,
      desc: 'Doctors said a knee injury ended his career at 17. He disagreed.',
      t: { compassion: 12, composure: 4 }, caps: { dunk: -3, perD: -2 }, long: -4, loy: 6 },
    // rare, and only bad news
    { id: 'prodigy', name: 'Spoiled Prodigy', rarity: 'rare', w: 10, neg: true,
      desc: 'Told he was the next big thing since he was 12. He has never had to work for anything, and it shows.',
      t: { hustle: -8, compassion: -6, composure: -3 }, long: -4, loy: -10 },
    { id: 'burnout', name: 'Burnt Out', rarity: 'rare', w: 10, neg: true,
      desc: 'Has played year-round since he was eight. Somewhere along the way the game stopped being fun.',
      t: { compassion: -10, hustle: -4, composure: -2 }, long: -4 },
    { id: 'glass', name: 'Glass Body', rarity: 'rare', w: 10, neg: true,
      desc: 'Two surgeries before the draft. The talent is there, but his body keeps letting him down.',
      t: { hustle: -3 }, caps: { dunk: -4, perD: -4, layup: -3, steal: -2 }, long: -10 },
    { id: 'themiss', name: 'The Miss', rarity: 'rare', w: 10, neg: true,
      desc: 'Missed two free throws with a title on the line in college. The whole country saw it, and he still hears about it.',
      t: { composure: -12 }, caps: { ft: -3 } },

    // ---------------------------------------------------------------- EPIC
    { id: 'homeless', name: 'Homeless', rarity: 'epic', w: 10,
      desc: 'Spent years without a home: shelters, friends\' couches, and a rec center that let him stay until closing. The court was the one place that was always his. He is hungry.',
      t: { composure: 8, hustle: 12, compassion: 12 }, loy: 10 },
    { id: 'dirtcourt', name: 'Dirt-Court Discovery', rarity: 'epic', w: 10,
      desc: 'Did not pick up a basketball until he was 16. A scout found him playing barefoot on a dirt court and booked him a flight the next week.',
      t: { hustle: 8, compassion: 8 }, caps: { block: 4, reb: 3, intD: 2, dribble: -3, three: -3 }, long: 6, loy: 9 },
    { id: 'legacy', name: 'Second Generation', rarity: 'epic', w: 10,
      desc: 'His father is a legend in this league. Grew up in locker rooms, with the jumper and the bloodline to prove it.',
      t: { composure: 7, hustle: -4 }, caps: { three: 3, mid: 3, pass: 2 }, fame: 8, loy: 4 },

    // ---------------------------------------------------------------- LEGENDARY
    { id: 'chosen', name: 'The Chosen One', rarity: 'legendary', w: 10,
      desc: 'On magazine covers at 16. The whole world watched him grow up, and somehow he has lived up to all of it.',
      t: { composure: 10, hustle: 6, compassion: 6 },
      caps: { layup: 2, dunk: 2, inside: 2, mid: 2, three: 2, ft: 2, dribble: 2, pass: 2, reb: 2, perD: 2, intD: 2, steal: 2, block: 2 }, fame: 12 },
    { id: 'gymborn', name: 'Born in the Gym', rarity: 'legendary', w: 10,
      desc: 'His mom went into labour courtside at a high school game. He has not left the gym since.',
      t: { composure: 8, hustle: 10, compassion: 14 }, caps: { three: 3, mid: 3, ft: 3 }, long: 4, loy: 5 }
  ];

  // v12 (Shine): YOUR career origin is picked on draft night: Normal, La Liga or The Chosen One. The two new ones are
  // career-only (never rolled for league players, never in the old picker). Their bigger effects (age, fame, fans, draft
  // slot, creation budget, the spotlight) live in sim.js (CAREER_ORIGINS); here they only carry the trait change + text.
  var CAREER = [
    { id: 'c_liga', name: 'La Liga', rarity: 'uncommon', w: 0, career: true,
      desc: 'Turned pro in Europe at 16 and spent four years fighting grown men for minutes. Nobody here knows his name yet, but nothing rattles him.',
      t: { composure: 5 } },
    { id: 'c_chosen', name: 'The Chosen One', rarity: 'legendary', w: 0, career: true,
      desc: 'Straight from high school with the whole world watching. Everything is expected of him. Every miss is a headline.' }
  ];
  CAREER.forEach(function (o) { LIST.push(o); });
  var BY_ID = {}, BY_RARITY = {}, RAR = {};
  RARITIES.forEach(function (r, i) { RAR[r.id] = r; r.rank = i; BY_RARITY[r.id] = []; });
  LIST.forEach(function (o) { o.t = o.t || {}; o.caps = o.caps || {}; o.fame = o.fame || 0; o.long = o.long || 0; o.loy = o.loy || 0; BY_ID[o.id] = o; if (!o.career) BY_RARITY[o.rarity].push(o); });

  function get(id) { return BY_ID[id] || BY_ID.normal; }
  function rarity(id) { return RAR[(get(id)).rarity]; }
  // the chance of one roll landing on this exact origin (0..1)
  function chanceOf(id) {
    var o = get(id), tier = BY_RARITY[o.rarity], tw = 0;
    if (o.career) return 0;
    tier.forEach(function (x) { tw += x.w; });
    return RAR[o.rarity].p * o.w / tw;
  }
  // one roll: R is a function returning 0..1 (Math.random or the game's seeded RNG)
  function roll(R, opts) {
    opts = opts || {};
    var x = R(), acc = 0, tier = RARITIES[0];
    for (var i = 0; i < RARITIES.length; i++) { acc += RARITIES[i].p; if (x < acc) { tier = RARITIES[i]; break; } }
    var list = BY_RARITY[tier.id].filter(function (o) { return !(opts.noNeg && o.neg); });
    if (!list.length) list = BY_RARITY.common;
    var tw = 0; list.forEach(function (o) { tw += o.w; });
    var y = R() * tw;
    for (var j = 0; j < list.length; j++) { y -= list[j].w; if (y < 0) return list[j].id; }
    return list[list.length - 1].id;
  }
  // origins YOU may pick without rolling at creation
  function pickable(id) { var o = get(id), r = o.rarity; return !o.career && (r === 'common' || r === 'uncommon'); }
  function traitMod(id, key) { return get(id).t[key] || 0; }
  function capMod(id, key) { return get(id).caps[key] || 0; }
  function longevity(id) { return id ? get(id).long || 0 : 0; }
  function loyalty(id) { return id ? get(id).loy || 0 : 0; }
  // short "+8 Composure · +5 Dribble ceiling" style list of effects (attribute labels come from the caller)
  function effects(id, labels) {
    var o = get(id), out = [];
    TRAITS.forEach(function (T) { var v = o.t[T.key]; if (v) out.push({ kind: 'trait', key: T.key, label: T.label, v: v }); });
    var ck = Object.keys(o.caps);
    if (ck.length === 13 && ck.every(function (k) { return o.caps[k] === o.caps[ck[0]]; })) out.push({ kind: 'cap', key: 'all', label: 'Every ceiling', v: o.caps[ck[0]] });
    else ck.forEach(function (k) { out.push({ kind: 'cap', key: k, label: ((labels && labels[k]) || k) + ' ceiling', v: o.caps[k] }); });
    if (o.loy) out.push({ kind: 'loy', key: 'loyalty', label: 'Loyalty', v: o.loy });
    if (o.long) out.push({ kind: 'age', key: 'long', label: 'Longevity', v: o.long });
    if (o.fame) out.push({ kind: 'fame', key: 'fame', label: 'Starting fame', v: o.fame });
    return out;
  }

  var Origins = { TRAITS: TRAITS, RARITIES: RARITIES, LIST: LIST, BY_ID: BY_ID, BY_RARITY: BY_RARITY, get: get, rarity: rarity,
    chanceOf: chanceOf, roll: roll, pickable: pickable, traitMod: traitMod, capMod: capMod, longevity: longevity, loyalty: loyalty, effects: effects, ROLLS: 3 };
  if (typeof window !== 'undefined') window.HR.Origins = Origins;
  if (typeof module !== 'undefined' && module.exports) module.exports = Origins;
})();
