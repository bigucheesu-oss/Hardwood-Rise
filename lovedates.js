// Hardwood Rise — HR.LoveDates (v72): one night (or one afternoon) with one woman. It decides what the date is about and
// builds it as steps of lines and choices for the date view: her own first date, the paparazzi, The Talk, a chapter of one
// of her storylines, a question only she would ask, something that happens at that place, her birthday, an apology, the
// night another one of them walks in, then for a girlfriend the kids talk, her family, a trip, the proposal, the wedding,
// a baby. end() adds it all up. Words come from lovetext.js and lovearcs.js; the life around it is love.js.
//
//   opts(st, id, when)  -> { why, force, story, venues, propose }      what you can pick
//   start(st, id, { w, v, story, ring }) -> scene { id, v, title, steps: [{ lines, ch: [{ t, tag, d, res, x, no }] }], bye, bad, second }
//   end(st, picks)      -> { chem0, chem, d, fx, ev, text, decide, lost, rel }
(function () {
  'use strict';
  var HR = window.HR = window.HR || {};
  var LV = HR.Love, U = LV._, TX = HR.LoveText, AR = HR.LoveArcs, pick = U.pick, chance = U.chance, clamp = U.clamp, R = U.R;
  var CUR = null;

  var COST = { rooftop: 3500, sushi: 2400, bowling: 300, gallery: 800, arcade: 250, yacht: 45000, paris: 70000, museum: 120, cafe: 60, gala: 12000, club: 4000, fair: 180 };
  var DAY = ['cafe', 'beach', 'museum', 'gallery', 'bowling', 'arcade', 'fair', 'court', 'kitchen', 'track', 'drive', 'yacht'];
  var NIGHT = ['rooftop', 'sushi', 'couch', 'drive', 'bowling', 'arcade', 'fair', 'club', 'court', 'kitchen', 'cafe', 'beach', 'gala', 'yacht', 'paris'];
  var PRIVATE = { home: 1, couch: 1, kitchen: 1, phone: 1, family: 1, drive: 1, hospital: 1, chapel: 1, court: 1, studio: 1 };
  var FIRST_V = { sunny: 'cafe', dry: 'sushi', diva: 'rooftop', poet: 'cafe', boss: 'sushi', wild: 'cafe', shy: 'cafe', tease: 'rooftop', guarded: 'cafe', mama: 'rooftop', nerd: 'cafe', hoop: 'arcade' };
  var RINGS = [{ n: 'A simple band', p: 18000, b: -4 }, { n: 'A classic 2-carat', p: 120000, b: 4 }, { n: 'The Iceberg (6 carats)', p: 900000, b: 10 }];
  function offN(st) { return U.offN(st); }
  function D() { return HR.Days; }

  // ------------------------------------------------------------------ small moments that can happen with anybody
  var FREE = [
    { l: [['nar', 'A kid comes up and asks you for a photo. He\'s shaking.']], c: [['Take it, and invite his family to a game', 'sweet', [['nar', 'The kid shakes harder. His dad shakes hardest.']]], ['Make it a group selfie with {her}', 'flashy', [['nar', 'She photobombs it. It\'s everywhere by morning.', 'selfie']], { fx: { fansP: 0.004 } }], ['"Not right now, buddy"', 'cold', [['nar', 'The kid walks away. She watches him go.']]]] },
    { l: [['nar', '{her} steals a fry off your plate. Then another. Then four.', 'fry']], c: [['Steal her dessert in revenge', 'funny', [['her', 'This is war.', 'm:laugh:point']]], ['Slide her the whole plate', 'sweet', [['do', 'You slide her the whole plate.', 'fry'], ['her', 'You\'re a good man.']]], ['Order her her own fries', 'humble', [['her', 'They don\'t taste as good when they\'re mine.']]]] },
    { l: [['her', 'If you never touched a basketball, where would you be right now?', 'm:calm:chin']], c: [['The honest answer', 'deep', [['me', 'Probably still in my hometown. Working. Wondering what if.'], ['do', 'She takes your hand.', 'hand']]], ['"A dentist"', 'funny', [['her', 'You\'d have to kneel. The whole time.', 'laugh']]], ['"I\'d be great at anything"', 'flashy', [['her', 'And so humble.', 'm:smirk:roll']]]] },
    { l: [['nar', 'Her phone buzzes. It\'s a man\'s name. She flips it face down.', 'herphone']], c: [['Say nothing', 'humble', [['nar', 'You let it go. She notices that you did.']]], ['"Tell him I said hi"', 'funny', [['her', 'I\'m going to. He\'s going to hate it.', 'm:laugh:phone']]], ['"Who\'s that?"', 'bold', [['her', 'My ex. He wants attention. He\'s not getting it.']]]] },
    { l: [['nar', 'Somewhere behind you a slow song comes on.', 'music']], c: [['Ask her to dance', 'sweet', [['do', 'You pull her close.', 'slow'], ['nar', 'You\'re a foot and a half taller. You make it work.']]], ['Dance terribly on purpose', 'funny', [['nar', 'She laughs so hard she has to hold on to something.', 'laugh']]], ['"I don\'t dance"', 'cold', [['her', 'Noted.', 'm:flat:look']]]] },
    { l: [['nar', 'Someone recognizes {her}. Not you. They have no idea who you are.']], c: [['Offer to take the photo for them', 'humble', [['nar', 'You take eleven. You\'re very good at it.']]], ['"I\'m kind of famous too"', 'flashy', [['nar', '"Are you her bodyguard?"']]], ['Become her bodyguard', 'funny', [['nar', 'You stay in character all night. You frisk a waiter.', 'laugh']]]] },
    { l: [['her', 'I\'m so stressed about {work} that I dreamed about a spreadsheet.', 'm:sad:palm']], c: [['Just listen', 'deep', [['nar', 'She talks for an hour. You don\'t try to fix it.'], ['her', 'You didn\'t try to fix it.', 'm:fond:chin']]], ['Make her forget it exists', 'funny', [['nar', 'By the end of the night she can\'t remember the word "spreadsheet."', 'laugh']]], ['Offer to throw money at it', 'flashy', [['her', 'I have money. I wanted you.']]]] },
    { l: [['her', 'Explain the pick-and-roll to me. Like I\'m five.', 'm:smile:leanin']], not: ['hoop'], c: [['Use the salt and pepper', 'humble', [['nar', 'The pepper sets a great screen. She gets it before the salt does.']]], ['Run it on her, right here', 'funny', [['nar', 'She screens you so hard you go into a plant.', 'laugh']]], ['"It\'s complicated"', 'cold', [['her', 'So am I. Try.', 'm:mad:cross']]]] },
    { l: [['her', 'Tell me something nobody knows about you.', 'm:calm:leanin']], c: [['That you\'re scared of not being enough', 'deep', [['do', 'She doesn\'t say anything. She just moves closer.', 'lean']]], ['That you can\'t swim', 'funny', [['her', 'You\'re almost seven feet tall. Just stand up.', 'laugh']]], ['That you\'ve never lost at Uno', 'flashy', [['her', 'Oh, you\'re going to lose at Uno.', 'm:smirk:point']]]] }];
  // once there's a baby in the house
  var KIDLIFE = [
    { k: 'feed', v: 'home', n: '3 AM', l: [['nar', '{kid} is awake. {kid} has been awake since one. {her} is asleep sitting up.']], c: [['Take the shift. Let her sleep', 'sweet', [['nar', 'You walk eleven laps of the living room and explain zone defense. {kid} is out by the 2-3.', 'holdbaby']], { fx: { energy: -8 } }], ['Sing. Badly', 'funny', [['nar', 'Everybody\'s awake now. Everybody\'s laughing.', 'laugh']]], ['"I\'ve got a game tomorrow"', 'cold', [['her', 'So do I. It\'s called being awake.', 'm:mad:palm']]]] },
    { k: 'steps', v: 'home', n: 'First steps', l: [['nar', '{kid} lets go of the couch, stands there, and looks at both of you as if this was your idea.']], c: [['Get down on the floor, arms out', 'sweet', [['nar', 'Four steps. Four! Then a crash. Then applause.', 'cry']]], ['Do the play-by-play', 'funny', [['nar', '"{kid} at the top of the key..." {her} is crying and laughing into her sleeve.', 'laugh']]], ['Film it for the page', 'flashy', [['nar', 'It gets forty million views. You watched it through a screen.']], { fx: { fansP: 0.01 } }]] }];
  var MARRY = {
    sunny: ['YES! Yes! I knew it, I KNEW it, your pocket had a CORNER!', 'I promise to be your biggest fan. Loudly. Legally.'], dry: ['Yes. Get up. You\'ll hurt your knee. Yes.', 'I don\'t do speeches. I do you. That came out wrong. I\'m keeping it.'], diva: ['YES. Hold it up to the light. Higher. YES.', 'I vowed never to share a spotlight. Here. Stand in it with me.'],
    poet: ['Yes. In every tense there is. Yes.', 'I have written about love my whole life. I was guessing.'], boss: ['Yes. No amendments. Yes.', 'I\'ve signed a thousand contracts. This is the only one I read twice, just because I liked it.'], wild: ['YES! Let\'s do it TONIGHT! Is there a boat?', 'I\'ve left everywhere I\'ve ever been. I\'m not leaving here.'],
    shy: ['Yes. That was the loudest I\'ve ever said anything.', 'I practiced this in the mirror. It\'s easier with you than with me.'], tease: ['You\'re serious. You\'re... oh my God. Yes, you idiot. Yes.', 'I have forty jokes about marriage. I\'m not going to need any of them.'], guarded: ['I unpacked the bag. Last week. I didn\'t know how to tell you. Yes.', 'You never once asked me to hurry. That\'s how I got here.'],
    mama: ['Oh, baby. Oh, come here. Yes. Yes. Have you EATEN?', 'I\'ve looked after people my whole life. Then you asked me how I was.'], nerd: ['Yes! P equals one! That\'s, that means it\'s certain! YES!', 'Penguins do this with a rock. I just want everyone to know that you started with a rock.'], hoop: ['AND ONE! YES! Did you see that? He got DOWN! YES!', 'My dad says you never leave your feet unless you know where you\'re going. I know where I\'m going.']
  };

  // ------------------------------------------------------------------ building blocks
  function mk(cx, c) {   // one choice from the script: [what you say, tag, what happens, extras]
    var tag = c[1], x = c[3] ? Object.assign({}, c[3]) : null, res = c[2], L = cx.L;
    if (res === 'PUB') { var out = ['diva', 'wild', 'tease', 'hoop', 'sunny', 'boss'].indexOf(cx.c.pk) >= 0; res = [['her', out ? 'Let them look.' : 'Not yet. I want this to be ours for a little while.', out ? 'm:smirk:hair' : 'm:shy:tuck']]; if (out) x = { set: { pub: 1 } }; }
    var o = { t: U.fill(c[0], cx.nm), tag: tag, d: tag === 'none' ? 0 : U.tagD(cx.c, tag, L), res: (res || []).map(function (l) { return [l[0], U.fill(l[1], cx.nm), l[2]]; }), x: x };
    if (x && x.sorry) o.d = x.sorry + Math.floor(R(L) * 3);
    if (x && x.cost && (cx.st.player.cash || 0) < x.cost) o.no = 'You can\'t afford it';
    if (o.d >= 9) o.res.push(['nar', pick(L, U.persona(cx.c).pos)]); else if (o.d <= -5) o.res.push(['nar', pick(L, U.persona(cx.c).neg)]);
    return o;
  }
  function step(cx, l, c, more) { return Object.assign({ lines: l.map(function (x) { return [x[0], U.fill(x[1], cx.nm), x[2]]; }), ch: c.map(function (o) { return mk(cx, o); }) }, more || {}); }
  function unused(cx, pre, arr, ok) { var r = cx.r, a = arr.map(function (x, i) { return i; }).filter(function (i) { return !r.used[pre + i] && (!ok || ok(arr[i])); }); if (!a.length) return -1; var i = a[Math.floor(R(cx.L) * a.length)]; r.used[pre + i] = 1; return i; }
  function moment(cx) {   // something from the shared pile; it starts over once you've lived through all of it
    var i = unused(cx, 'f', FREE, function (x) { return !x.not || x.not.indexOf(cx.c.pk) < 0; });
    if (i < 0) { FREE.forEach(function (x, k) { delete cx.r.used['f' + k]; }); i = unused(cx, 'f', FREE, function (x) { return !x.not || x.not.indexOf(cx.c.pk) < 0; }); }
    return step(cx, FREE[i].l, FREE[i].c);
  }
  function placeStep(cx, v) { var a = TX.V[v]; if (!a) return null; var i = unused(cx, 'v' + v, a); return i < 0 ? null : step(cx, a[i].l, a[i].c); }
  function topic(cx) { var a = U.persona(cx.c).top, i = unused(cx, 't', a); return i < 0 ? null : step(cx, a[i].l, a[i].c); }
  function quiz(cx) {   // did you listen?
    var c = cx.c, r = cx.r, L = cx.L, ks = Object.keys(AR.QUIZ).filter(function (k) { return r.know[k] && !r.used['q' + k]; }); if (!ks.length) return null;
    var k = pick(L, ks), F = AR.FACTS, right = c.facts[k], pool = (k === 'pet' ? F.pet.map(function (p) { return p[1]; }) : F[k]).filter(function (x) { return x !== right; }), a = pool.splice(Math.floor(R(L) * pool.length), 1)[0], b = pool.splice(Math.floor(R(L) * pool.length), 1)[0]; r.used['q' + k] = 1;
    var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
    var ch = [right, a, b].map(function (x, i) { var ok = !i; return { t: cap(x), tag: 'quiz', d: ok ? 11 : -6, res: ok ? [['her', 'You remembered. You actually remembered.', 'm:moved:heart']] : [['her', 'It\'s ' + right + '. I told you that.', 'm:sad:look']] }; });
    for (var i = 2; i > 0; i--) { var j = Math.floor(R(L) * (i + 1)), t = ch[i]; ch[i] = ch[j]; ch[j] = t; }
    return { lines: [['her', AR.QUIZ[k], 'm:smirk:chin']], ch: ch };
  }

  // ------------------------------------------------------------------ what could tonight be?
  function canPropose(st, id) { var L = LV.ensure(st), r = L.rels[id]; return !!(r && L.main === id && !r.f.engaged && !r.f.married && r.n >= 9 && r.chem >= 55 && (r.noProp || 0) <= offN(st)); }
  // a chapter waiting for the two of you. force: it happens whatever you had in mind
  function chapter(st, id) {
    var L = LV.ensure(st), r = L.rels[id], c = LV.byId(st, id), N = offN(st), mine = L.main === id, k, a, X, b;
    if (r.away) return { k: 'phone', v: 'phone', n: 'A date over the phone', force: 1 };
    if (r.f.caught) return { k: 'caught', v: 'home', n: 'She wants the truth', force: 1 };
    if (r.born) return { k: 'born', v: 'hospital', n: 'It\'s time', force: 1 };
    if (r.n === 0) return { k: 'first', v: r.fv && FIRST_V[c.pk] !== 'arcade' && c.fav.indexOf(r.fv) >= 0 && ['cafe', 'sushi', 'rooftop', 'museum'].indexOf(r.fv) >= 0 && c.pk !== 'wild' && c.pk !== 'diva' ? r.fv : FIRST_V[c.pk], n: 'First date' };   // her idea. Yours counts too: see start()
    if (r.f.engaged && !r.f.married && r.n - (r.engN || 0) >= 2) return { k: 'wedding', v: 'chapel', n: 'The wedding', force: 1 };
    U.arcTick(st, r);
    if (!r.mad) for (k = 0; k < 2; k++) { var w = 'jp'[k]; a = r.arc[w]; if (!a || a.end || a.nx > N) continue; X = U.arcOf(c, w, r); b = X.b[a.i]; if (b && b.x === 'd') return { k: 'arc', w: w, v: b.v, n: b.n, arc: X.n }; }
    if (mine && !r.mad) {
      if (r.f.married && !r.f.preg && L.kids.length < 3 && c.kids !== 'no' && r.f.meKids !== 'no' && r.n - (r.wedN || 0) >= 2 && r.n - (r.bornN == null ? -99 : r.bornN) >= 5 && r.n - (r.tryN || 0) >= 2) return { k: 'baby', v: 'home', n: 'She has something to tell you' };
      if (!r.ch.drama && r.n >= 5) return { k: 'drama', v: 'home', n: 'The rumor' };
      if (!r.ch.kids && r.n >= 6) return { k: 'kids', v: null, n: 'A big question' };
      if (!r.ch.family && r.n >= 7) return { k: 'family', v: 'family', n: 'Meet her family' };
      if (!r.ch.trip && r.n >= 8) return { k: 'trip', v: (st.player.cash || 0) > 300000 ? 'paris' : 'beach', n: 'A weekend away' };
      if (r.f.married && L.kids.some(function (q) { return !q.m || q.m === id; })) { for (k = 0; k < KIDLIFE.length; k++) if (!r.used['kl' + k]) return { k: 'kidlife', i: k, v: 'home', n: KIDLIFE[k].n }; }
      if (r.n % 2 === 0) for (k = 0; k < AR.LIFE.length; k++) { var j = (k + U.hash(id)) % AR.LIFE.length, y = AR.LIFE[j]; if (!r.used['l' + j] && !(y.move && !r.f.moved)) return { k: 'life', i: j, v: y.v, n: y.n }; }
    }
    return null;
  }
  function why(st, id, w) {
    var L = LV.ensure(st), r = L.rels[id]; if (!r) return 'It\'s over';
    if (r.dt) return 'You already saw her today';
    if (!U.isNight(st)) return 'Not tonight';
    if (!D().canUse(st, 'night')) return 'Your evening is taken';
    if (st.player.energy < 6) return 'Too tired';
    return null;
  }
  function opts(st, id, w) {
    var L = LV.ensure(st), r = L.rels[id], c = LV.byId(st, id); if (!r || !c) return null;
    var ch = chapter(st, id), cash = st.player.cash || 0, plan = L.book.filter(function (b) { return b.id === id && b.n === offN(st); })[0], known = r.n >= 1;
    var a = (w === 'day' ? DAY : NIGHT).filter(function (v) { return HR.Places.V[v]; });
    if (plan && plan.v && a.indexOf(plan.v) < 0 && HR.Places.V[plan.v]) a.unshift(plan.v);   // the place you two agreed on is always there on the night
    var vs = a.map(function (v) { var cost = COST[v] || 0; return { v: v, n: LV.placeName(v), cost: cost, ok: !cost || cash >= cost, fav: known && c.fav.indexOf(v) >= 0, plan: !!(plan && plan.v === v), late: LV.lateOk(st, id, v), last: r.lv === v }; });
    vs.sort(function (x, y) { return (y.plan ? 1 : 0) - (x.plan ? 1 : 0) || (y.fav ? 1 : 0) - (x.fav ? 1 : 0) || x.cost - y.cost; });
    return { why: why(st, id, w), force: ch && ch.force ? { n: ch.n, v: ch.v } : null, story: ch && !ch.force ? { n: ch.n, arc: ch.arc || null, v: ch.v, first: ch.k === 'first' ? 1 : 0 } : null, venues: vs, plan: plan || null,
      propose: canPropose(st, id) ? RINGS.map(function (x, i) { return { i: i, n: x.n, p: x.p, ok: cash >= x.p }; }) : null };
  }

  // ------------------------------------------------------------------ tonight
  function start(st, id, o) {
    var L = LV.ensure(st), r = L.rels[id], c = LV.byId(st, id); if (!r || !c) return null; o = o || {};
    var P = U.persona(c), w = o.w || 'night', kid = L.kids.filter(function (k) { return !k.m || k.m === id; }).slice(-1)[0];
    var cx = { st: st, L: L, r: r, c: c, nm: U.names(st, id, { kid: kid ? kid.n : 'The baby' }) }, ch = chapter(st, id), mine = L.main === id, sc = null, cash = st.player.cash || 0;
    var bk = L.book.filter(function (b) { return b.id === id && b.n === offN(st); })[0], can = function (v) { return v && HR.Places.V[v] && (!COST[v] || COST[v] <= cash); };
    if (!o.story && !can(o.v) && bk && can(bk.v)) o = Object.assign({}, o, { v: bk.v });   // no place picked: it's the one you booked
    if (o.ring != null && o.ring >= 0) sc = proposal(cx, RINGS[o.ring]);
    else if (ch && ch.k === 'first') sc = CH.first(cx, !o.story && can(o.v) && o.v !== ch.v ? { v: o.v, yours: 1 } : ch);   // a first date is a first date wherever you take her
    else if (ch && (ch.force || o.story)) sc = CH[ch.k](cx, ch);
    if (!sc) sc = normal(cx, o.v && (!COST[o.v] || COST[o.v] <= cash) ? o.v : pick(L, c.fav.filter(function (v) { return !COST[v] || COST[v] <= cash; }).concat(['home']).slice(0, 2)));
    if (mine && r.f.pub && !sc.arrive0 && sc.k === 'normal' && chance(L, 0.12)) sc.steps[0].lines.unshift(['nar', 'Three photographers are already outside. You\'ve both stopped noticing.', 'paps']);
    sc.id = id; sc.w = w; sc.cost = sc.cost != null ? sc.cost : 0; sc.place = LV.placeName(sc.v); sc.chem = r.chem;
    sc.bye = sc.bye || [['nar', pick(L, P.bye)]]; sc.bad = sc.bad || [['nar', P.bad]]; sc.main = mine; sc.nm = cx.nm;
    sc.seed = U.hash(id + ':' + r.n); sc.flower = r.know.flower ? c.facts.flower : null;
    CUR = sc; return sc;
  }
  // a night with no chapter waiting: she gets there, something only she would ask, and something that happens at that place
  function normal(cx, v) {
    var L = cx.L, r = cx.r, c = cx.c, P = U.persona(c), N = offN(cx.st), steps = [], mine = L.main === r.id, title = null, sec = null, arr = r.mad ? P.mad : c.sure && r.n % 3 === 1 ? TX.SURE.arrive[Math.floor(r.n / 3) % TX.SURE.arrive.length] : [P.arrive[(r.arr = (r.arr || 0) + 1) % P.arrive.length]];
    var ln = arr.map(function (l) { return [l[0], U.fill(l[1], cx.nm), l[2]]; });
    if (r.mad) { steps.push(step(cx, [], AR.SORRY)); title = 'The apology'; }
    else if (r.bd === N) { steps.push(step(cx, AR.BDAY, [['Give her ' + (r.know.dream ? 'something for "' + c.facts.dream + '"' : 'a gift you agonized over'), 'none', [['do', 'She opens it very slowly.', 'gift'], ['her', r.know.dream ? 'I told you that ONE time.' : 'It\'s perfect. You were so worried. It\'s perfect.', 'm:moved:wipe']], { d: r.know.dream ? 14 : 8, cost: 2000 }], ['Get the whole place to sing', 'funny', [['nar', 'Forty strangers and one very serious tuba.', 'laugh']], { d: 4 }], ['Rent a billboard', 'flashy', [['nar', 'It\'s her face, eighty feet wide. You can see it from here.']], { d: 4, cost: 40000, fx: { fansP: 0.005 } }]])); title = 'Her birthday'; }
    var run = runIn(cx, v);
    if (run && !r.mad) { steps.push(run.step); sec = run.id; title = run.n; }
    if (!sec) {
      if (r.n === 1 && !r.ch.paps && !PRIVATE[v]) { r.ch.paps = 1; var pi = U.hash(r.id + L.seed) % AR.C.paps.length, pp = AR.C.paps[pi]; steps.push(step(cx, pp.l, pp.c)); title = pp.n; cx.k = 'paps'; }
      else if (!L.main && !r.mad && r.n >= 3 && (r.ult === 2 || !(r.askN > N))) { steps.push(theTalk(cx)); title = 'The talk'; cx.k = 'ask'; }
      else { var s = (r.n >= 3 && chance(L, 0.35) && quiz(cx)) || topic(cx) || quiz(cx) || moment(cx); steps.push(s); }
      if (steps.length < 2 || cx.k !== 'ask') { var ps = steps.length < 3 ? placeStep(cx, v) : null; if (ps) steps.push(ps); else if (steps.length < 2 && cx.k !== 'ask') steps.push(moment(cx)); }
    }
    if (!sec && cx.k !== 'ask' && LV.lateOk(cx.st, r.id, v)) { steps.push(lateStep(cx, v)); title = title || (v === 'drive' ? 'The lookout' : 'Movie night'); }
    steps[0].lines = ln.concat(steps[0].lines);
    return { k: cx.k || (sec ? 'runin' : 'normal'), v: v, title: title || (mine ? 'Date night' : r.n === 1 ? 'Second date' : 'Date ' + (r.n + 1)), cost: COST[v] || 0, steps: steps, second: sec ? { id: sec } : null };
  }
  // v88 (Shine): the love is high and neither of you wants to go home. A kiss, she's at your window, the light goes
  // out, and then it's morning. Nothing else is ever shown or described.
  var LATE = {
    couch: ['The movie ended twenty minutes ago. Neither of you has moved.', 'You couldn\'t say what the movie was about. Neither could she.', 'The credits are rolling. She turns the volume all the way down.', 'It\'s "are you still watching?" on the screen. Nobody\'s watching.'],
    drive: ['You park at the lookout and turn the engine off. The whole city is down there. She\'s looking at you.', 'The radio\'s playing something slow. Neither of you has said a word in a while.', 'The windows are up and the city\'s a long way down. She takes her seatbelt off.', 'You were going to drive her home an hour ago.'],
    bold: ['So are you going to keep looking at me like that, or are you going to do something about it?', 'I\'m not tired. Are you tired?', 'Come here. I\'m not going to ask twice.', 'You have a game coming up. I know. I don\'t care.'],
    soft: ['I don\'t want to go home yet.', 'Can I stay? With you, I mean.', 'I keep trying to say goodnight. I keep not doing it.', 'Stay a little longer. Please.'],
    wake: ['You wake up first. She\'s still asleep, and she has all of the blanket.', 'Morning. She\'s out cold. You try very hard not to move.', 'The sun\'s up. She isn\'t. You lie there a while and don\'t think about basketball once.', 'You\'re awake before the alarm. She stole the blanket at some point. You let her have it.'],
    am: ['By the time you\'re out of the shower she\'s made coffee, and she\'s humming.', 'An hour later she\'s up. There was coffee. Most of it\'s gone.', 'Later she\'s in the kitchen, dancing to something with no music on.', 'Breakfast. She\'s laughing at something on her phone and won\'t say what.'],
    say: ['Go win. Then call me.', 'You look calm. I did that.', 'Whoever\'s guarding you next, I feel bad for him.', 'Eat something. You\'ve got a game to win.', 'I\'ll be watching. Make it look easy.']
  };
  function lateStep(cx, v) {
    var L = cx.L, big = ['diva', 'boss', 'tease', 'wild', 'hoop'].indexOf(cx.c.pk) >= 0 || cx.c.sure, a = LATE[v], hers = big ? LATE.bold : LATE.soft, n = cx.r.lateN || 0, h = U.hash(cx.r.id), at = function (x) { return x[(h + n) % x.length]; };
    return step(cx, [['nar', at(a)], ['her', at(hers), big ? 'm:flirt:leanin' : 'm:shy:tuck']], [
      ['Kiss her. Tonight can go late', 'none', [['do', 'You kiss her. She pulls you closer.', 'kiss'], ['nar', (v === 'drive' ? 'You make it back to yours in eight minutes. ' : '') + 'She stops at the window and looks back at you. The light goes out.', 'dark'], ['nar', at(LATE.wake), 'asleep'], ['nar', at(LATE.am), 'morning'], ['her', LATE.say[(h + n * 2) % LATE.say.length], 'm:fond']], { d: 6, late: 1 }],
      ['Hold her hand and stay right here', 'sweet', [['do', 'She puts her head on your shoulder.', 'lean']]],
      ['Call it a night. Rest up for the game', 'none', [['her', 'Look at you, being responsible.', 'm:smile:nod']], { d: -1, rest: 1 }]]);
  }
  // another one of them walks in. More of them, more often; never two nights in a row
  function runIn(cx, v) {
    var L = cx.L, st = cx.st, N = offN(st), r = cx.r; if (PRIVATE[v] || (L.runN != null && N - L.runN < 7) || r.n < 1) return null;
    var a = U.ids(L).filter(function (x) { var o = L.rels[x]; return x !== r.id && !o.away && o.n >= 2 && o.chem >= 35 && !(o.f.openrel) && !(o.f.side && L.main === r.id); }); if (!a.length) return null;
    if (!chance(L, 0.05 + a.length * 0.045 + (a.indexOf(L.main) >= 0 ? 0.05 : 0))) return null;
    var id = a.indexOf(L.main) >= 0 && chance(L, 0.6) ? L.main : pick(L, a), x = AR.RUNIN[(L.runI = (L.runI || 0) + 1) % AR.RUNIN.length]; L.runN = N;
    cx.nm.other = LV.byId(st, id).first;
    return { id: id, n: x.n, step: step(cx, x.l, x.c.map(function (c) { return [c[0], 'none', c[2], c[3]]; }), { second: id }) };
  }
  function theTalk(cx) {
    var L = cx.L, r = cx.r, P = U.persona(cx.c), n = r.askI = (r.askI || 0) + 1, open = U.ids(L).length > 1 && r.f.open && r.ult !== 2, ok = r.chem >= 55 + (open ? P.jl * 14 : 0), pb = null;
    var s = step(cx, AR.C.ask[(U.hash(r.id) + n) % AR.C.ask.length].l, [['"Let\'s keep it fun for now"', 'none', [['her', n > 1 ? 'You said that last time.' : 'Fun. Okay. Fun.', 'm:flat:look']], { d: n > 1 ? -12 : -4, stall: 1 }], ['"I don\'t want to rush you. Or me"', 'humble', [['her', 'That\'s fair. I don\'t love it. But it\'s fair.', 'm:calm:nod']], { stall: 1 }]]); void pb;
    s.ch.unshift({ t: U.fill('Ask {her} to be your girlfriend', cx.nm), tag: 'ask', d: ok ? 12 : -4, x: ok ? { gf: 1 } : { stall: 1 }, res: ok ? [['me', 'I don\'t want this with anybody else. Be my girlfriend.'], ['her', P.yes, 'm:moved:heart'], ['do', 'She takes your hand.', 'hand']] : [['me', 'Be my girlfriend.'], ['her', U.fill(P.no, Object.assign({ other: other(cx) }, cx.nm)), 'm:sad:down']] });
    return s;
  }
  function other(cx) { var a = U.ids(cx.L).filter(function (x) { return x !== cx.r.id; }); return a.length ? LV.byId(cx.st, a[0]).first : 'someone'; }

  // ------------------------------------------------------------------ the chapters
  var CH = {
    first: function (cx, ch) {
      var P = U.persona(cx.c), v = ch.v, a = ch.yours ? [topic(cx) || moment(cx)] : [step(cx, P.d1.l, P.d1.c)], b = placeStep(cx, v) || moment(cx); a.push(b);
      if (ch.yours) { var hi = P.arrive[0]; a[0].lines.unshift(['nar', U.fill('First date, and the place was your idea. {her} looks around, then at you.', cx.nm)], [hi[0], U.fill(hi[1], cx.nm), hi[2]]); }   // her own opening is written for the place she'd pick
      return { k: 'first', v: v, title: 'First date', cost: Math.min(COST[v] || 0, Math.max(0, cx.st.player.cash || 0)), steps: a };
    },
    phone: function (cx) { var i = unused(cx, 'ph', AR.PHONE); if (i < 0) { AR.PHONE.forEach(function (x, k) { delete cx.r.used['ph' + k]; }); i = unused(cx, 'ph', AR.PHONE); } var x = AR.PHONE[i]; return { k: 'phone', v: 'phone', title: x.n, steps: [step(cx, x.l, x.c)], bye: [['nar', 'You both say "you hang up" for a while. It\'s embarrassing. It\'s nice.']], bad: [['nar', 'The call ends.']] }; },
    arc: function (cx, ch) {
      var X = U.arcOf(cx.c, ch.w, cx.r), a = cx.r.arc[ch.w], b = X.b[a.i];
      return { k: 'arc', aw: ch.w, v: ch.v, title: b.n, sub: X.n, steps: [step(cx, b.l, b.c.map(function (c) { var x = Object.assign({}, c[3] || {}); if (x.s) x.arc = ch.w; return [c[0], c[1], c[2], x]; }))] };
    },
    life: function (cx, ch) { var x = AR.LIFE[ch.i]; cx.r.used['l' + ch.i] = 1; return { k: 'life', v: x.v, title: x.n, steps: [step(cx, x.l, x.c), topic(cx) || moment(cx)] }; },
    kidlife: function (cx, ch) { var x = KIDLIFE[ch.i]; cx.r.used['kl' + ch.i] = 1; return { k: 'life', v: x.v, title: x.n, steps: [step(cx, x.l, x.c)] }; },
    drama: function (cx) {
      var L = cx.L, man = pick(L, Object.keys(LV.MEN)), x = AR.C.drama[U.hash(cx.r.id) % AR.C.drama.length]; cx.nm.man = LV.MEN[man];
      return { k: 'drama', v: 'home', title: x.n, man: man, steps: [step(cx, x.l, [['"I trust you. You don\'t owe me anything"', 'sweet', [['her', x.t, 'm:moved:heart']], { d: 6 }], ['"What was that?"', 'bold', [['her', 'I can\'t believe I have to explain this.', 'm:mad:cross'], ['her', x.t]]], ['Post something petty first', 'flashy', [['nar', 'You post "some people move different 🤔". The internet does the rest.', 'myphone'], ['her', 'You put us on BLAST?', 'm:mad:point']], { d: -10, fx: { haters: 200 }, petty: 1 }]])] };
    },
    kids: function (cx) {
      var c = cx.c, r = cx.r, x = AR.C.kids[U.hash(cx.r.id + 'k') % AR.C.kids.length], her = r.arc.p && r.arc.p.k === 'daughter' ? 'I\'ve got Poppy. She asked me for a brother. I said I\'d talk to management.' : c.kids === 'yes' ? 'I want kids. Like, three. Maybe four.' : c.kids === 'no' ? 'Honestly? I don\'t want kids. I never have. I need you to hear that.' : 'I don\'t know yet. Someday, maybe? Ask me when I\'ve slept.';
      var ans = function (t, k, r0) { var same = k === c.kids; return { t: t, tag: 'kids', d: k === 'maybe' ? 2 : c.kids === 'maybe' ? 4 : same ? 14 : -15, x: { set: { meKids: k } }, res: [['her', same && k !== 'maybe' ? 'Oh, thank God. Same. Same.' : k === 'maybe' || c.kids === 'maybe' ? 'Okay. We\'ve got time to figure it out.' : r0, same ? 'm:moved:heart' : k === 'maybe' ? 'm:calm:nod' : 'm:sad:down']] }; };
      var two = { lines: [], ch: [ans('"I want kids too"', 'yes', 'Oh. We should talk about that more.'), ans('"I don\'t want kids"', 'no', '...Oh. Okay. That\'s a lot to think about.'), ans('"Someday. Not yet"', 'maybe', '')] };
      var s = step(cx, x.l, []); s.ch = [{ t: 'Ask what she wants first', tag: 'ask', d: 3, res: [['me', 'You first. Do you want kids?'], ['her', her, 'm:calm:chin']], next: [two] }, ans('"I do. A house full of them"', 'yes', 'Oh. I don\'t. I really don\'t.'), ans('"I don\'t. I\'d rather you hear it now"', 'no', '...Oh. Okay. That\'s a lot to think about.')];
      return { k: 'kids', v: x.v, title: x.n, steps: [s], bye: [['nar', 'A big conversation. You\'re glad you had it.']], bad: [['nar', 'Neither of you says much on the way home.']] };
    },
    family: function (cx) {
      var r = cx.r, bless = r.chem >= 70, x = AR.C.family[U.hash(r.id + 'f') % AR.C.family.length];
      var s = step(cx, x.l, [['Do the dishes with her mom', 'sweet', [['nar', 'She washes, you dry. She tells you things about {her} at seven that you will use forever.']]], ['Let every cousin climb on you', 'funny', [['nar', 'You have four children on you. A fifth is measuring you with a tape.', 'laugh']]]]);
      s.ch.push({ t: 'Ask her dad for his blessing', tag: 'bold', d: bless ? 12 : -6, x: bless ? { set: { bless: 1 } } : null, res: bless ? [['nar', 'He shakes your hand for a very long time. Then he goes and stands by the grill with his back to you, and his shoulders are moving.'], ['nar', 'It\'s a yes.']] : [['nar', '"It\'s been a few months, son," he says. He\'s not wrong.']] });
      return { k: 'family', v: 'family', title: x.n, steps: [s], bye: [['her', 'They liked you. My dad never likes anyone.', 'm:fond:hand']] };
    },
    trip: function (cx, ch) {
      var r = cx.r, ok = r.chem >= 62, v = ch.v, s = step(cx, AR.C.trip[v], [['Just be here. Don\'t say anything', 'sweet', [['do', 'She leans on you and you both watch the lights.', 'lean']]], ['"We should do this every year"', 'deep', [['her', 'Every year. Listen to you. Every year.', 'm:moved:heart']]]]);
      s.ch.unshift({ t: 'Ask her to move in with you', tag: 'ask', d: ok ? 12 : -3, x: ok ? { set: { moved: 1 } } : null, res: ok ? [['me', 'Move in with me.'], ['her', 'I already have a drawer. I want the whole closet.', 'm:smirk:point']] : [['me', 'Move in with me.'], ['her', 'Slow down, superstar. Not yet.', 'm:smile:palm']] });
      return { k: 'trip', v: v, title: v === 'paris' ? 'A night in Paris' : 'A weekend away', cost: COST[v] || 0, steps: [s, placeStep(cx, v) || moment(cx)] };
    },
    caught: function (cx) {
      var L = cx.L, st = cx.st, r = cx.r, P = U.persona(cx.c), who = r.who && LV.byId(st, r.who), club = !who && r.club, again = (r.forg || 0) >= 1; cx.nm.other = who ? who.first : 'her';
      var l = club ? [['nar', 'She\'s got the club photos up on her phone when you walk in. You, VIP, a group of models.', 'herphone'], ['her', 'Explain.', 'm:mad:cross']] : who ? [['nar', 'She\'s sitting very still. There\'s a picture of you and {other} on her phone, and she\'s turned it so it\'s facing you.', 'herphone'], ['her', again ? 'Twice. You did it twice.' : 'How long?', 'm:mad:cross']] : [['nar', 'She found the texts. Not all of them. Enough.', 'herphone'], ['her', 'I read them out loud, you know. In our kitchen. To nobody.', 'm:sad:cross']];
      var stay = r.chem + (club ? 25 : 0) - (again ? 45 : 0) >= 58, res1 = stay ? [['nar', 'It takes until morning. She doesn\'t forgive you. She says she\'ll try. That\'s more than you had coming.', 'cry']] : [['her', 'Thank you for telling me the truth.', 'm:sad:down'], ['her', 'It doesn\'t fix it.'], ['nar', 'She gets up and leaves.', 'storm']];
      var open = P.side && r.chem >= 60 && !again && !club, s = step(cx, l, [
        [club ? '"I shouldn\'t have been there. I\'m sorry"' : '"It\'s true. I\'m ending it tonight"', 'none', res1, { d: stay ? -8 : -30, truth: 1, go: stay ? 0 : 1 }],
        ['"It was nothing. You\'re overreacting"', 'none', [['her', 'I\'m under-reacting. This is me under-reacting.', 'm:mad:point'], ['nar', 'She takes her coat.', 'storm']], { d: -30, go: 1 }],
        ['"I don\'t think I can be with just one person"', 'none', open ? [['nar', 'She thinks about it for a long time.'], ['her', 'Then we have rules. And I get to have them too. And you never, ever lie to me again.', 'm:calm:point']] : [['her', 'Then be with none.', 'm:mad:look'], ['nar', 'The door closes very quietly. That\'s worse.', 'storm']], open ? { d: -4, open: 1 } : { d: -30, go: 1 }]]);
      void L;
      return { k: 'caught', v: 'home', title: club ? 'The club photos' : 'She knows', steps: [s], bye: [['nar', 'A very long night.']], bad: [['nar', 'A very long night.']] };
    },
    wedding: function (cx) {
      var c = cx.c, P = cx.st.player, cost = clamp(Math.round((80000 + c.fame * 12000) / 10000) * 10000, 100000, 1500000), can = (P.cash || 0) >= cost, me = P.name.split(' ').slice(-1)[0];
      return { k: 'wedding', v: 'chapel', title: 'The wedding', cost: can ? cost : 0, steps: [
        step(cx, [['nar', 'A week before the wedding, her lawyer sends over a prenup.']], [['Sign it, no questions', 'humble', [['do', 'She kisses the top of your head.', 'kiss']]], ['Add a clause: she gets the sneakers', 'funny', [['her', 'I\'m going to sell every single pair.', 'laugh']]], ['Refuse to sign', 'bold', [['her', 'Wow. Okay. We\'ll talk about this later.', 'm:mad:look']], { d: -8 }]]),
        step(cx, [['nar', can ? 'It costs ' + U.usd(cost) + '. You pay for all of it. It\'s worth every cent.' : 'You can\'t cover the whole wedding, so she pays for most of it. She says it doesn\'t matter.'], ['her', MARRY[c.pk][1], 'm:moved:heart'], ['nar', 'Your turn. Every person you\'ve ever loved is looking at you.']], [['Read what you wrote. Cry halfway through', 'sweet', [['nar', 'You make it two lines in. So does everyone else.', 'cry']]], ['Make the whole room laugh', 'funny', [['nar', 'The whole room laughs. Then you say the last line, and nobody does.', 'laugh']]], ['Keep it short and true', 'deep', [['me', 'I promise to show up. Every day. Like it\'s game day.']]]])],
        bye: [['do', 'You kiss the bride.', 'kiss'], ['nar', 'Mr. and Mrs. ' + me + '. Or Mr. and Mrs. ' + c.last + '. You\'ll figure it out.']], bad: [['do', 'You kiss the bride.', 'kiss']], fx: { fansP: 0.06, fame: 2 } };
    },
    baby: function (cx) {
      return { k: 'baby', v: 'home', title: 'Big news', steps: [step(cx, [['nar', '{her} hands you a small box after dinner. Inside: a tiny pair of basketball shoes.', 'baby'], ['her', 'So.', 'm:moved:heart']], [['Pick her up and spin her around', 'sweet', [['do', 'You pick her up and spin her around.', 'spin'], ['nar', 'You almost hit the ceiling fan. Neither of you cares.']]], ['Sit down on the floor and cry', 'deep', [['nar', 'She sits down with you. You stay there until the food is cold.', 'cry']]], ['"Is it a point guard?"', 'funny', [['her', 'It\'s the size of a blueberry, babe.', 'laugh']]]])], bye: [['nar', 'You promise not to tell anybody. (You tell your mom.)']], bad: [['nar', 'You promise not to tell anybody. (You tell your mom.)']] };
    },
    born: function (cx) {
      var L = cx.L, used = L.kids.map(function (k) { return k.n; }), pool = ['Kai', 'Nova', 'Jordan', 'Zion', 'Luna', 'Rio', 'Miles', 'Aaliyah', 'Ezra', 'Sage', 'Theo', 'Amani', 'Remy', 'Isla', 'August'].filter(function (n) { return used.indexOf(n) < 0; }), a = []; while (a.length < 3) a.push(pool.splice(Math.floor(R(L) * pool.length), 1)[0]);
      return { k: 'born', v: 'hospital', title: 'Welcome to the world', steps: [{ lines: [['nar', 'You got the call at 4 AM. You made it with twenty minutes to spare.'], ['her', 'Say hi to your kid.', 'm:moved:down'], ['nar', 'What do you name them?']], ch: a.map(function (n) { return { t: n, tag: 'name', d: 10, x: { baby: n }, res: [['me', n + '.'], ['her', 'Hi, ' + n + '. We\'ve been waiting for you.', 'm:moved:heart']] }; }) }], bye: [['do', 'You hold your kid for the first time.', 'holdbaby'], ['nar', 'Nothing has ever weighed less or meant more.']], fx: { fansP: 0.02 } };
    }
  };
  function proposal(cx, ring) {
    var r = cx.r, c = cx.c, L = cx.L, P = U.persona(c), M = MARRY[c.pk], v = c.fav.filter(function (x) { return !COST[x] || COST[x] <= (cx.st.player.cash || 0) - ring.p && x !== 'club'; })[0] || 'home';
    var base = r.chem + ring.b + (r.f.bless ? 6 : 0) - (r.f.kidsRift ? 25 : 0) - (r.sus >= 35 ? 12 : 0) + (c.worth > 50e6 && ring.p < 100000 ? -6 : 0); void P;
    var m = function (t, tag, line) { var d = U.tagD(c, tag, L), yes = base + d >= 72; return { t: t, tag: tag, d: yes ? 20 : -14, ring: ring.p, x: { prop: yes ? 'yes' : 'no', cost: ring.p }, res: [['me', U.fill(line, cx.nm)]].concat(yes ? [['nar', 'She\'s crying. She\'s nodding.', 'cry'], ['her', M[0], 'm:moved:gasp'], ['do', 'You slide the ring onto her finger.', 'ringon']] : [['nar', 'She looks at the ring for a long time.'], ['her', 'I love you. I\'m not ready. I\'m so sorry.', 'm:sad:wipe']]) }; };
    return { k: 'propose', v: v, title: 'The proposal', sub: ring.n, cost: COST[v] || 0, steps: [{ lines: [['nar', 'The ring has been in your pocket all night. Your hands are shaking more than they ever have at the free throw line.'], ['do', 'You get down on one knee and open the box.', 'ring']], ch: [m('"You\'re my best friend. Marry me"', 'sweet', '{her}, you\'re my best friend. Marry me.'), m('"I was never scared of anything until you"', 'deep', 'I was never scared of anything until I met you. Marry me.'), m('"Will you be the Mrs. to my MVP?"', 'funny', 'Will you be the Mrs. to my MVP?')] }], bye: [['nar', 'You drive home with the windows down.']], bad: [['nar', 'You drive her home. You leave the radio off.']] };
  }

  // ------------------------------------------------------------------ adding it up
  function walk(sc, picks) {   // the choices you made, in order (a choice can open another step)
    var steps = sc.steps.slice(), out = []; picks = picks || [];
    for (var i = 0; i < steps.length; i++) { var o = steps[i].ch[picks[i] || 0] || steps[i].ch[0]; out.push(o); if (o.next) steps = steps.slice(0, i + 1).concat(o.next, steps.slice(i + 1)); }
    return out;
  }
  function end(st, picks) {
    var sc = CUR; CUR = null; if (!sc) return null;
    var L = LV.ensure(st), id = sc.id, r = L.rels[id], c = LV.byId(st, id); if (!r || !c) return null;
    var P = st.player, chem0 = r.chem, ev = [], posts = [], out = { d: 0, fx: [] }, N = offN(st), fx = { energy: sc.k === 'phone' ? -1 : sc.w === 'day' ? -5 : -6 }, k, run = null, lost = null, dec = null, wasMain = L.main;
    var nm = { me: P.name, her: c.name, hf: c.first, mh: U.handleOf(P.name) }, chosen = walk(sc, picks), wedDone = 0, late = 0, more = [];
    if (sc.fx) for (k in sc.fx) fx[k] = (fx[k] || 0) + sc.fx[k];
    // v88 a woman with a name and money of her own gets the check
    var ST = LV.statusOf(c); if (sc.cost && ST.pays && sc.k !== 'wedding' && r.n >= 1 && !r.mad) more.push('💳 She got the check. ' + U.usd(sc.cost) + '.'); else if (sc.cost) fx.cash = (fx.cash || 0) - sc.cost;
    // out with her: the day's bookkeeping first, so a breakup below ends a date that happened
    U.went(st, id, sc.v); D().useSlot(st, 'night'); D().exDone(st);
    if (sc.k === 'arc') { var A0 = r.arc[sc.aw]; A0.i++; A0.nx = N + 2; }
    var wasMad = r.mad; r.mad = 0;
    chosen.forEach(function (o) {
      var x = o.x; U.bump(r, o.d); if (!x) return;
      U.extra(st, id, { fx: x.fx, cost: x.cost, set: x.set, s: x.s, arc: x.arc, d: x.d }, out);
      if (x.late) late = 1; if (x.rest) fx.energy = (fx.energy || 0) + 4;
      if (x.stall) { r.askN = N + 3; }
      if (x.gf) { r.askN = 0; ev.push('gf'); }
      if (x.run) run = x.run;
      if (x.petty) posts.push({ a: 'me', c: 'news', t: 'some people move different 🤔', k: 'fan', ab: ['me'] });
      if (x.flowers && !r.know.flower) r.know.flower = 1;
      if (x.baby) { L.kids.push({ n: x.baby, d: U.dayN(st), s: st.season, m: id }); r.born = 0; r.due = null; r.f.preg = 0; r.bornN = r.n; ev.push('baby'); }
      if (x.prop === 'yes') { r.f.engaged = 1; r.engN = r.n; ev.push('engaged'); } else if (x.prop) { r.noProp = N + 3; ev.push('declined'); }
      if (x.truth) { r.forg = (r.forg || 0) + 1; var w = r.who; r.f.caught = 0; r.cn = null; r.sus = 10; if (!r.club && !x.go) { (w && L.rels[w] ? [w] : U.ids(L).filter(function (q) { return q !== id; })).forEach(function (q) { LV.breakUp(st, q, 'you'); }); } r.who = null; r.club = 0; ev.push('truth'); }
      if (x.open) { r.f.openrel = 1; r.f.caught = 0; r.cn = null; r.sus = 0; r.who = null; r.club = 0; ev.push('open'); }
      if (x.go) lost = LV._.leave(st, id, 'cheat', 1);
    });
    if (!lost) {
      if (wasMad && r.mad === 0 && r.str > 0) r.str = Math.max(0, r.str - 0.5);
      if (sc.k === 'kids') { r.ch.kids = 1; var mk2 = r.f.meKids; if (mk2 && c.kids !== 'maybe' && mk2 !== 'maybe' && mk2 !== c.kids) { r.f.kidsRift = 1; ev.push('rift'); } }
      if (['drama', 'family', 'trip'].indexOf(sc.k) >= 0) r.ch[sc.k] = 1;
      if (sc.k === 'wedding') { r.f.married = 1; r.f.moved = 1; r.wedN = r.n; ev.push('married'); wedDone = 1; if (!r.f.pub) r.f.pub = 1; }
      if (sc.k === 'baby') { r.f.preg = 1; r.due = N + 5; ev.push('preg'); }
      if (L.main === id) r.sus = Math.max(0, r.sus - 14);
    }
    // two of them in one room
    if (run && sc.second && L.rels[sc.second.id] && L.rels[id]) {
      var oid = sc.second.id, o2 = L.rels[oid], on = LV.byId(st, oid).first, M = L.main;
      if (run === 'truth') { U.bump(r, -10); U.bump(o2, -12); r.f.open = o2.f.open = 1; [id, oid].forEach(function (q) { var z = L.rels[q]; if (z) { z.lied = 0; z.jeal = null; z.f.dark = 0; } }); if (M === id || M === oid) { var mr = L.rels[M]; mr.forg = (mr.forg || 0) + 1; if (mr.forg > 1 || mr.chem < 60) lost = U.leave(st, M, 'cheat'); else if (M === id || M === oid) { mr.sus = 40; } } }
      else if (run === 'lie') { U.bump(r, -20); U.bump(o2, -22); [id, oid].forEach(function (q) { var z = L.rels[q]; if (!z) return; if (q === M) { z.sus = 100; z.who = q === id ? oid : id; } else if (z.chem < 40) { lost = U.leave(st, q, 'her'); } else { z.mad = 1; z.lied = 1; } }); }
      else { var stay = run === 'her' ? id : oid, go = run === 'her' ? oid : id; U.bump(L.rels[stay], 6); if (go === M) lost = U.leave(st, go, 'cheat'); else { var gr = L.rels[go]; U.bump(gr, -26); gr.mad = 1; gr.f.open = 1; if (gr.chem < 35) lost = U.leave(st, go, 'her'); } if (stay === M && L.rels[M]) { L.rels[M].sus = Math.max(L.rels[M].sus, 55); L.rels[M].who = go; } }
      ev.push('run:' + run); posts.push({ a: 'tea', c: 'rum', t: U.fill('👀 {me} was at dinner with {her} tonight when {o} walked in. A witness describes the mood as "loud."', { me: P.name, her: c.name, o: LV.byId(st, oid).name }), k: 'rumor', ab: ['me'], mag: 1.8 }); void on;
    } else if (L.rels[id]) {
      var how = r.f.pub ? 'pub' : PRIVATE[sc.v] ? 'home' : 'seen', hit = U.seenWith(st, id, how);
      if (wasMain && wasMain !== id && hit.indexOf(wasMain) >= 0) { ev.push('spotted'); posts.push({ a: 'starwatch', c: 'rum', t: U.fill('📸 {me} out tonight with {her}. One question: does {g} know?', { me: P.name, her: c.name, g: LV.byId(st, wasMain).name }), k: 'rumor', ab: ['me'], mag: 2, img: { m: 'ext', x: 'date', v: sc.v, c: id } }); }
    }
    // dating someone famous, in public, is a lot of attention
    if (L.rels[id] && r.f.pub) {
      fx.fansP = (fx.fansP || 0) + 0.001 + Math.pow(c.fame / 100, 1.5) * 0.015; if (c.fame > (+P.fame || 0) + 8) fx.fame = (fx.fame || 0) + 1;
      if (L.main === id && c.fame >= 50 && N - (r.adN == null ? -9 : r.adN) >= 4) { r.adN = N; var ad = Math.round(c.fame * c.fame * 45 / 5000) * 5000; fx.cash = (fx.cash || 0) + ad; more.push('📈 A brand paid ' + U.usd(ad) + ' to have the two of you at their party.'); }
    }
    // staying over: it carries into your next game, and a girlfriend who isn't her notices you never texted back
    var sp = late && L.rels[id] ? LV.glow(st, id) : null; if (late && L.rels[id]) { ev.push('late'); var MM = L.main && L.main !== id && L.rels[L.main]; if (MM && !MM.f.openrel) { MM.sus = clamp(MM.sus + 9, 0, 100); more.push('🌙 ' + LV.byId(st, L.main).first + ' texted you all night. You didn\'t answer.'); } }
    if (ev.indexOf('gf') >= 0 && L.rels[id]) { dec = LV.official(st, id); r.lv = sc.v; }
    if (L.rels[id]) U.restep(L, r);
    var chips = D().apply(st, fx).concat(out.fx || []); if (sp) chips.unshift({ k: 'energy', v: sp.e, t: '⚡ +' + sp.e + ' energy next game' }, { k: 'lv', v: sp.c, t: '🧠 +' + sp.c + ' composure next game' });
    // the internet finds out
    var img = { m: 'ext', x: 'date', v: sc.v, c: id };
    if (L.rels[id]) {
      if (sc.k === 'paps' && r.f.pub) posts.push({ a: 'tea', c: 'rum', t: U.fill('EXCLUSIVE 📸 {me} and {her} leaving together tonight. Hand in hand. Findr really works 👀', nm), k: 'rumor', ab: ['me'], img: img, mag: 1.8 });
      else if (sc.k === 'paps') posts.push({ a: 'starwatch', c: 'rum', t: U.fill('Blind item: which {job} snuck out the back door last night with a pro basketball player? 👀', { job: c.job.toLowerCase() }), k: 'rumor', ab: ['me'] });
      if (sc.k === 'drama') posts.unshift({ a: 'starwatch', c: 'rum', t: U.fill('👀 {her} and {man}. That\'s it. That\'s the post. Where\'s {me}?', { her: c.name, man: LV.MEN[sc.man] || 'a mystery man', me: P.name }), k: 'rumor', ab: ['me'], mag: 1.5 });
      if (ev.indexOf('engaged') >= 0) { posts.push({ a: 'c:' + id, c: 'news', t: 'I SAID YES 💍🤍', k: 'fan', ab: ['me'], img: img, mag: 3 }); posts.push({ a: 'tea', c: 'rum', t: U.fill('ENGAGED!!! {me} proposed to {her} tonight. The ring is visible from space 💍', nm), k: 'rumor', ab: ['me'], mag: 2 }); if (!r.f.pub) { r.f.pub = 1; U.ids(L).forEach(function (q) { if (q !== id && L.rels[q].f.dark) U.findsOut(st, q); }); } }
      if (ev.indexOf('declined') >= 0 && r.f.pub) posts.push({ a: 'starwatch', c: 'rum', t: U.fill('Sources say {me} proposed to {her}... and she said NOT YET. 😬', nm), k: 'rumor', ab: ['me'], mag: 2 });
      var T = HR.Sim && HR.Sim.myTeam ? HR.Sim.myTeam(st) : null;
      if (wedDone) { posts.push({ a: 'c:' + id, c: 'news', t: U.fill('Mr. & Mrs. 🤍 forever starts today. @{mh}', nm), k: 'fan', ab: ['me'], img: { m: 'ext', x: 'date', v: 'chapel', c: id }, mag: 3 }); if (T) posts.push({ a: 't:' + T.id, c: 'news', t: U.fill('Congratulations to {me} and {her} on their wedding! 🤍', nm), k: 'team', ab: ['me'] }); }
      if (ev.indexOf('baby') >= 0) { posts.push({ a: 'c:' + id, c: 'news', t: U.fill('welcome to the world, ' + L.kids[L.kids.length - 1].n + ' 🤍 our whole heart. @{mh}', nm), k: 'fan', ab: ['me'], mag: 2.5 }); if (T) posts.push({ a: 't:' + T.id, c: 'news', t: U.fill('Welcome to the family, little one! Congratulations {me} and {her}! 🍼', nm), k: 'team', ab: ['me'] }); }
    }
    if (posts.length) D().twPost(st, 'love:' + id + ':' + r.n + ':' + N, posts.map(function (p) { return p; }));
    // she texts you after
    if (L.rels[id]) { U.push(st, id, 's', sc.title + (sc.k === 'phone' ? '' : ' · ' + sc.place)); if (sc.k === 'first') U.herText(st, id, r.chem - chem0 >= 8 ? pick(L, ['Home safe. That was a really good night.', 'Okay. So when\'s the next one?', 'I\'m still smiling. It\'s a problem.']) : pick(L, ['Home. Thanks for tonight.', 'Got home okay.'])); delete L.un[id]; }
    var dd = Math.round(r.chem - chem0); chips.unshift({ k: 'chem', v: dd, t: (dd >= 0 ? '+' : '') + dd + ' ❤' });
    var text = ev.indexOf('gf') >= 0 ? c.first + ' is your girlfriend' : ev.indexOf('engaged') >= 0 ? 'You\'re engaged' : ev.indexOf('declined') >= 0 ? 'She said not yet' : lost ? lost.first + ' is gone' : ev.indexOf('open') >= 0 ? 'New rules' : null;
    return { chem0: Math.round(chem0), chem: Math.round(r.chem), d: dd, fx: chips, ev: ev, text: text, decide: dec, lost: lost, rel: LV.view(st, id), id: id, more: more };
  }

  HR.LoveDates = { opts: opts, why: why, start: start, end: end, walk: walk, chapter: chapter, canPropose: canPropose, RINGS: RINGS, COST: COST, DAY: DAY, NIGHT: NIGHT, FREE: FREE, KIDLIFE: KIDLIFE, MARRY: MARRY };
})();
