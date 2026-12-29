// Hardwood Rivals — v78 HR.Tour (Shine): the new player's tutorial.
// "Start working on a tutorial after getting your contract": the stamped contract greys out and the price is lit up
// ("you're gonna need an agent"); the welcome cinematic walks into the GM's office and the GM talks to you; back in the
// game the GM's head sits next to a text box and explains every place the first time you walk in (the home screen first:
// the debut game, train or rest, the scouting report and your role, the player to watch), opening its pages as he talks; the coach talks you through
// your first game; and after your second game the best player on the team takes your phone and shows you Findr (unless
// you found Findr yourself first, in which case its tutorial played then).
//
// Nothing here is written for a particular team or player. Every line is built from the save: the club that drafted you,
// its city, its GM's personality, its direction, its coach's offense, tonight's opponent, your role, your money. A step
// whose target is not on the screen is skipped, so a layout that changes (an off day, a missing card) never stalls it.
//
// st.tour = { v: 1, on: 1, gm: 0|1, seen: { today, off, player, team, league, city, tv, park, game, star, findr } }
// Only a career started after v78 has st.tour, so older saves never see any of this. SKIP TUTORIAL turns it off for good.
//
// HR.Tour.init(api)            ui.js hands over what the tour needs (the save, the stage, the live game)
// HR.Tour.begin(st)            a new career: the tour is on
// HR.Tour.contract(ctx)        signing.js: the page is stamped -> Promise when the player has read the box
// HR.Tour.gmHold(st)           -> { run(h) } for HR.Arrival.run's ctx.hold, or null
// HR.Tour.afterGame(go, info)  ui.js leaveGame: the locker-room scene after game two, then go()
// HR.Tour.script(st, name)     the steps of a chapter, as data (tests read these without a browser)
// HR.Tour.gmLines(st, view)    what the GM says in his office
(function () {
  'use strict';
  var isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
  var HR = typeof window !== 'undefined' ? (window.HR = window.HR || {}) : (typeof global !== 'undefined' && global.HR) || {};
  var A = null;                  // ui.js api
  var RUN = null;                // the box on screen
  var busy = false;              // a scene of ours owns the screen (the locker room)
  var CHAPTERS = ['today', 'player', 'team', 'league', 'city', 'tv', 'park'];   // the places on the home screen

  // ------------------------------------------------------------------ small helpers
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function firstOf(n) { return String(n || '').trim().split(/\s+/)[0] || 'Rook'; }
  function lastOf(n) { var a = String(n || '').trim().split(/\s+/); return a[a.length - 1] || ''; }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function dot(s) { s = String(s || '').trim(); return !s ? '' : /[.!?]$/.test(s) ? s : s + '.'; }
  function ordinal(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function Sm() { return HR.Sim || null; }
  function call(fn) { try { var S = Sm(); return S && typeof S[fn] === 'function' ? S[fn].apply(S, [].slice.call(arguments, 1)) : null; } catch (e) { return null; } }
  function teamOf(st, x) { if (x && typeof x === 'object') return x; return call('team', st, x) || ((st.league && st.league.teams) || []).filter(function (t) { return String(t.id) === String(x); })[0] || null; }
  function usdS(n) { var M = HR.Money; return M && M.usdShort ? M.usdShort(n) : '$' + Math.round(+n || 0).toLocaleString('en-US'); }
  function bigN(n) { n = Math.round(+n || 0); return n >= 1e6 ? (Math.round(n / 1e5) / 10) + 'M' : n >= 1e4 ? Math.round(n / 1000) + 'K' : n >= 1000 ? (Math.round(n / 100) / 10) + 'K' : String(n); }

  // ------------------------------------------------------------------ the save
  function begin(st) { if (st && st.player && !st.commish) st.tour = { v: 1, on: 1, gm: 0, seen: {} }; return st; }
  function tourOf(st) { var T = st && st.tour; if (!T || !T.on) return null; if (!T.seen) T.seen = {}; return T; }
  function persist() { try { if (A && A.save) A.save(); } catch (e) { /* the next save carries it */ } }
  function mark(st, k) {
    var T = tourOf(st); if (!T) return;
    T.seen[k] = 1;
    if (CHAPTERS.concat(['game', 'findr']).every(function (c) { return T.seen[c]; })) { T.on = 0; T.done = 1; }
    persist();
  }
  function stop(st) { if (st && st.tour) { st.tour.on = 0; st.tour.skipped = 1; persist(); } }
  // games you have actually played in your career (a rest day is not one)
  function played(st) {
    var n = 0, P = st.player || {};
    ((P.career && P.career.seasons) || []).forEach(function (s) { if (s.season !== st.season) n += s.gp || 0; });
    (st.schedule || []).forEach(function (g) { if (g.played && g.result && !g.result.sat) n++; });
    return n;
  }

  // ------------------------------------------------------------------ what the lines are built from
  function facts(st) {
    var P = st.player || {}, t = call('myTeam', st) || teamOf(st, P.teamId) || {}, F = { first: firstOf(P.name), name: P.name || 'Rookie', team: t };
    var ng = call('nextGame', st), opp = ng ? teamOf(st, ng.opp) : null;
    F.ng = ng || null; F.opp = opp; F.home = !!(ng && ng.home); F.games = played(st); F.debut = F.games === 0 && st.season === ((P.draft && P.draft.season) || 1) && !((P.career && P.career.seasons) || []).some(function (s) { return s.season !== st.season; });
    var idn = call('teamIdentity', st, t.id), oid = opp ? call('teamIdentity', st, opp.id) : null;
    F.scheme = (idn && idn.scheme) || ''; F.role = idn ? (idn.roles || []).filter(function (r) { return r.isMe; })[0] || null : null;
    F.oppScheme = (oid && oid.scheme) || '';
    var mates = (call('teamRoster', st, t.id) || t.roster || []).filter(function (p) { return p && !p.isMe; }).slice().sort(function (a, b) { return (b.ovr || 0) - (a.ovr || 0); });
    F.star = mates[0] || null;
    var oR = opp ? (call('teamRoster', st, opp.id) || opp.roster || []) : [], w = oR[0] || null;
    if (oid && oid.builtAround && oid.builtAround.length) w = oR.filter(function (x) { return x.id === oid.builtAround[0].id; })[0] || w;
    F.watch = w;
    F.gm = call('gmView', st, t.id) || null; F.coach = t.coach || null;
    F.fin = call('financeView', st, t.id) || null;
    F.ovr = Math.round(call('ovr', P) || 0); F.sp = P.skillPoints || 0;
    var ar = P.archetype; F.arch = ar && typeof ar === 'object' ? ar.name : ar || '';
    var M = HR.Money || null, held = null, kn = null, ag = null;
    try { if (M) { held = M.held(st); kn = M.knowMine ? M.knowMine(st) : null; ag = M.agentOf(st); } } catch (e) { held = kn = ag = null; }
    F.left = held ? Math.max(0, (held.of || 0) - (held.games || 0)) : null; F.know = kn; F.agent = ag; F.cash = P.cash || 0;
    F.offseason = st.phase === 'offseason'; F.fans = P.fans || 0;
    F.pick = P.draft && P.draft.pick ? P.draft.pick : 0;
    return F;
  }
  function tn(t) { return t ? t.city + ' ' + t.name : 'the team'; }

  // ------------------------------------------------------------------ the GM's office (said during the welcome cinematic)
  function gmLines(st, v) {
    var F = facts(st), g = (v && v.gm) || F.gm || {}, t = (v && v.team) || F.team, L = [];
    var ego = +g.ego || 0, biz = +g.biz || 0, risk = +g.risk || 0, strat = (v && v.strat) || (F.fin && F.fin.strat) || 'middle';
    var top = (v && v.top && v.top[0]) || (F.star ? { name: F.star.name, ovr: Math.round(F.star.ovr || 0) } : null), coach = (v && v.coach) || F.coach || {};
    L.push({ pose: 'shake', text: '*' + F.first + '!* Come in, come in. ' + (g.name ? g.name + ', general manager of the ' + tn(t) + '.' : 'I run the ' + tn(t) + '.') });
    if (F.pick) L.push({ text: ego >= 67 ? 'I took you *' + ordinal(F.pick) + '* overall. People on TV called it a reach. I don\'t make reaches.' : risk >= 67 ? 'I took you *' + ordinal(F.pick) + '* overall. It was a gamble, and I like my gambles.' : 'We took you *' + ordinal(F.pick) + '* overall because everybody in this building wanted you.' });
    else L.push({ text: 'Nobody called your name on draft night. I called you the morning after. Remember who did.' });
    var vibe = v && (v.vibe || (v.place && v.place.line));
    L.push({ text: 'Welcome to *' + t.city + '*.' + (vibe ? ' ' + dot(cap(vibe)) : '') + ' This is home now.' });
    L.push({ text: strat === 'contend' ? 'We are built to *win right now*. Nobody hands a rookie minutes on a team like this. You take them.' : strat === 'rebuild' ? 'We are *rebuilding*. Young, patient, starting over. You\'ll get your chances early, so be ready for them.' : 'We are *growing*, one step at a time. Grow with us and there\'s a real place for you here.' });
    if (top) L.push({ text: '*' + top.name + '* is the best player we have. Watch how he works.' + (coach.name ? ' Coach ' + lastOf(coach.name) + ' decides your minutes. I decide your contract.' : '') });
    L.push({ text: biz >= 67 ? 'I\'ll be straight with you: this is a business. Play well and I pay you. Don\'t, and I move you.' : biz <= 33 ? 'We look after our own here. Give me your best and I\'ll have your back when it counts.' : 'Do your job, I\'ll do mine, and we\'ll get along fine.' });
    L.push({ text: 'Now. A lot is about to come at you at once, so I\'ll *walk you through it* myself. Your locker is downstairs.' });
    return L;
  }

  // ------------------------------------------------------------------ the chapters, as data
  // step: { sel (CSS selector, or [selectors] lit up together), text ('*gold*'), who, need: 'tap' (the player presses the
  // target), until() (what a tap has to cause), wait() (hold the step until this is true), pan (scroll a list while it
  // talks), pos: 'top' | 'bot', at: the place or page the step is on ('player:ratings'), opened before the step }. Steps come back in order; the engine drops the ones whose target is not there.
  function script(st, name, env) {
    var F = facts(st), T = (st && st.tour) || {}, s = [], opp = F.opp, e = env || {};
    var add = function (x) { if (x) { if (x.who === undefined) x.who = 'gm'; s.push(x); } };
    if (name === 'contract') {
      add({ who: null, sel: '.cs-terms > div:nth-child(5)', text: 'Wait. *' + (e.salary || 'that much') + '* a season? Which one is it?' });
      add({ who: null, sel: '.cs-total', text: 'As a player you can\'t calculate your contract very well. You\'re gonna need an *agent*.' });
    }
    if (name === 'today') {
      add({ text: T.gm ? 'Here we are, ' + F.first + '. The locker room. Every day of your career starts on this screen.' : F.first + '. ' + (F.gm && F.gm.name ? F.gm.name + ', your general manager. ' : '') + 'Welcome to ' + (F.team.city || 'the league') + '. Let me show you around. Every day starts on this screen.' });
      if (opp) add({ sel: '.gamecard', text: (F.debut ? 'This is your *debut game*! ' : 'This is your next game. ') + (F.home ? 'At home against the ' : 'On the road at the ') + tn(opp) + '.' });
      add({ sel: '.dk-play', text: '*PLAY* is always down here, whatever page you are on. A game takes 25 energy. Under 25 you are too tired to suit up.' });
      add({ sel: '.chip.en', text: 'Your *energy* is up here. Everything you do on the floor spends it.' });
      add({ sel: '.day-acts', text: 'Before you play, you can either *train* or *rest*. Training costs 20 energy and earns XP toward skill points. A rest day gives back 60, but you sit out the next game.' });
      add({ at: 'today:next', sel: '.card.scout', text: 'Tap the game to *scout* it. ' + (opp && F.oppScheme ? 'The ' + opp.name + ' run ' + F.oppScheme + ', and this tells you who they run it through.' : 'This is what tonight\'s opponent runs, and who they run it through.') });
      if (F.role) add({ at: 'today:next', sel: '.card.scout p.dim', text: 'And this is *your role*: ' + F.role.label + '. ' + dot(cap(F.role.note)) + ' Do the job and the coach gives you more of it.' });
      if (F.watch) add({ at: 'today:next', sel: '@watch', text: 'The *player to watch*: ' + F.watch.name + '. Tap any player in this game to open his card: ratings, body, the lot.' });
      add({ at: 'today', sel: '.tw-btn', text: 'Your *phone* lives up here: Tweeter, your messages and the rest of your apps, whenever you like.' });
      add({ at: 'today', sel: '.lane', text: '*Swipe sideways* for the next page. This tells you what is on either side: the scouting report, the *city*, the *TV studio* and the *park* are all this way. Tap the name to see the whole list.' });
      add({ at: 'today', sel: '.dock', text: 'And down here are you, the *team* and the *league*. Every one of them has pages to swipe through. Walk in and I\'ll show you around.' });
    }
    if (name === 'off') {
      add({ sel: '.od-head', text: 'An *off day*, ' + F.first + '. No game today' + (opp ? ', the ' + opp.name + ' are tomorrow' : '') + '. Tap here to scout them and see the week ahead.' });
      add({ sel: '.od-two', text: 'On an off day you get your work in, and you pick one. The *gym* builds your body. *Practice* puts you on the court with Coach to drill what your game needs. Either one costs 20 energy.' });
      add({ sel: '.od-note', text: 'This line is what last night\'s game says you should work on.' });
      add({ sel: '.od-ex', text: 'And one *invite* a day: a teammate at the park, a night out, a date. Take it or leave it.' });
      add({ sel: '.dk-play', text: 'When you are done, *go to sleep*. You get your energy back and tomorrow is game day.' });
    }
    if (name === 'player') {
      add({ at: 'player', sel: '.lcd', text: 'Your locker. This is you: *' + F.ovr + ' OVR* is your overall, every rating you have plus your Intangibles, which you earn by producing and winning. Rookies start low. That is the point.' });
      add({ at: 'player:ratings', sel: '.sp-row', text: F.sp > 0 ? 'Your *ratings*. You have *' + F.sp + ' skill point' + (F.sp === 1 ? '' : 's') + '*. Playing and training earn XP, and every level gives you more.' : 'Your *ratings*. *Skill points* come from levelling up. Play and train to earn XP.' });
      add({ at: 'player:ratings', sel: '.rz .grp', text: 'Spend them with the *+* buttons. Every rating has a *MAX* set by your body and your build, so decide what kind of player you want to be.' });
      add({ at: 'player:ratings', sel: '#tot-row', text: 'There is a limit on the *total* too. Nobody is great at everything. Be elite somewhere and give up something else.' });
      add({ at: 'player:game', sel: '#arch-card', text: 'Your *archetype*' + (F.arch ? ': ' + F.arch : '') + '. It is the kind of player your ratings add up to, and it changes as you grow. The *?* opens the full guide.' });
      add({ at: 'player:game', sel: '.tn-card', text: '*Tendencies* are how you play when your thumb is off the screen: off the ball, on defense, and in games you sim.' });
      add({ at: 'player:deals', sel: '.en-hub', text: '*Deals* has your contract and your endorsements: shoe deals and local companies. They come knocking as your fans grow.' });
      add({ at: 'player', sel: '.lane', text: 'Swipe on for *STATS*, every game you have played, *CAREER*, your totals and awards, and the game *SETTINGS*. *LOOK* on your card changes your hair and gear.' });
    }
    if (name === 'team') {
      add({ at: 'team:roster', sel: '.tm-line', text: 'The team gym. Your team, the *' + (F.team.name || 'club') + '*. Our record and where we sit in the league are right here.' });
      add({ at: 'team:roster', sel: '.ros', text: 'The *roster*. A crown is a superstar, a star is a team star. Tap anyone for his full card.' });
      add({ at: 'team:playbook', sel: '.offid', text: 'How we play' + (F.scheme ? ': *' + F.scheme + '*' : '') + '. Who the offense is built around, the plays we go to, and where you fit in it.' });
      add({ at: 'team:coach', sel: '.fo-rel', text: 'Two people run your career. ' + (F.coach && F.coach.name ? '*Coach ' + lastOf(F.coach.name) + '*' : 'The *coach*') + ' decides your role and your minutes. I decide your contract and whether you get traded. Both meters move with what you do.' });
      add({ at: 'team:gm', sel: '.fo-gm', text: 'And this is my *office*' + (F.gm && F.gm.type ? '. They call me *' + F.gm.type + '*' : '') + '. Risk, ego and business tell you how I deal. You\'ll want to know that the day you negotiate with me.' });
      add({ at: 'team:gm', sel: '.fo-mktsz', text: 'Our *market size*. A bigger market means an owner who spends more, and more brands that want your face.' });
      add({ at: 'team:pay', sel: '.fo-pay', text: 'The *payroll*: every contract on the team against the salary cap. Yours is in there, and you\'ll notice it is only a guess. The city explains why.' });
    }
    if (name === 'league') {
      add({ at: 'league', sel: '.lane', text: 'The *league*. Swipe through the standings, the best players and stat leaders, every team\'s moves, the draft, the history books, the records and the Hall of Fame.' });
      add({ at: 'league:standings', sel: '.s2-w', text: 'The top six in each conference go straight to the playoffs. Seven through ten fight it out in the play-in. Tap a team to see who they have.' });
    }
    if (name === 'city') {
      add({ at: 'city', sel: '.cy-money', text: 'The city. You may have noticed you haven\'t gotten a fraction of the money promised on your contract.' });
      add({ at: 'city', sel: '.cy-money > div:nth-child(3)', text: 'That\'s because *payday* comes at the *end of the season*' + (F.left != null && !F.offseason ? ', ' + F.left + ' game' + (F.left === 1 ? '' : 's') + ' from now' : '') + '. Your salary builds up game by game and lands all at once, with every bonus, merch royalty and endorsement cheque.' });
      add({ at: 'city', sel: '.tile[data-arg="bank"]', text: 'Can\'t wait? *The bank* will lend to you. There\'s an 8% fee, it comes straight out of your payday, and anything you can\'t cover grows another 8%. Borrow small.' });
      add({ at: 'city', sel: '.tile[data-arg="agency"]', text: '*The agency*. ' + (F.agent ? F.agent.name + ' already reads your contract for you.' : 'Right now you only half remember your own deal' + (F.know && F.know.text ? ': ' + F.know.text + ' a season' : '') + '.') + ' An agent knows the real number and negotiates the next one, for a yearly fee. Better agents cost more.' });
      add({ at: 'city', sel: '.tiles', text: 'And the rest is what the money is for: *sneakers*, *jewelry*, *designer clothes* and *homes*. Jewelry needs insurance and a home costs upkeep every payday, so don\'t buy what you can\'t carry.' });
    }
    if (name === 'tv') {
      add({ at: 'tv', sel: '.tiles', text: 'The *TV studio*. The crew talks about your games before and after you play them. The news from the whole league is one swipe further.' });
      add({ at: 'tv', sel: '.tile[data-act="tw"]', need: 'tap', hint: 'PRESS TWEETER', until: function () { return !!q('.tw-app'); }, text: 'One more thing in here. Press *TWEETER*.' });
      add({ when: function () { return !!q('.tw-app .tw-scroll'); }, inside: '.tw-app', pos: 'bot', pan: '.tw-app .tw-scroll', text: 'This is *Tweeter*! The league\'s social media. Fans, reporters, teammates and haters all post here about what happens in the games. Yours too.' });
      add({ sel: '.tw-app .tw-tabs', inside: '.tw-app', text: 'The tabs. *Home* is everything, *Following* is who you follow, *League News* breaks the trades and signings. Analytics, Memes and Rumors are exactly what they sound like.' });
      add({ sel: '.tw-app .tw-me', inside: '.tw-app', text: 'You post from here. What you say moves your *fans* and your image, so think before you send it.' });
      add({ sel: '.tw-app .tw-x[data-tw="close"]', inside: '.tw-app', need: 'tap', hint: 'CLOSE IT', until: function () { return !q('.tw-app'); }, text: 'That\'s Tweeter. It is on your phone too. Close it up here.' });
    }
    if (name === 'park') add({ at: 'park', sel: '.tiles', text: 'The *park*. Street ball, one on one, or any two teams you like. Nothing here counts for the season, so try things.' });
    if (name === 'done') add({ text: 'That\'s the whole building, ' + F.first + '. ' + (F.debut ? 'Now go play your first game.' : 'The rest you learn by playing.') });
    // ---- the first game: the coach
    if (name === 'g_intro') {
      add({ who: 'coach', text: (F.debut ? 'First one, ' + F.first + '. ' : '') + 'Nobody expects much from a rookie. Play hard, play smart, and let me worry about the rest.' });
      add({ who: 'coach', sel: '#dcirc', text: 'This circle is your *feet*. Drag inside it to move. Push it to the edge and you sprint.' });
      add({ who: 'coach', sel: '#dz-r', text: 'The buttons on this side change with the play: with the ball, without it, and on defense. I\'ll call them out as they come.' });
      if (st.rules && st.rules.play === 'moments') add({ who: 'coach', sel: '.mo-obj', text: 'That gold tag is the *moment* I put you in for. Win it, and the game goes back to simming until I need you again.' });
      else add({ who: 'coach', sel: '#mc-tg', text: 'That\'s your *teammate grade*. Good shots, good passes, screens and stops push it up. Forcing it and getting beat pull it down. It is how I judge your night.' });
      add({ who: 'coach', sel: '.mc-pz', text: 'Pause is up here if you need a second. Now go.' });
    }
    if (name === 'g_ball') {
      add({ who: 'coach', sel: '#dcirc', text: '*Ball\'s yours.* When a defender picks you up, the circle becomes your handle: slide your thumb around inside it to dribble, and drag out of the top to *drive*.' });
      add({ who: 'coach', sel: '#dz-r [data-arg="shoot"]', text: '*SHOOT*: hold it down and let go at the top of your jump. The meter shows your release. An open shot is a better shot.' });
      add({ who: 'coach', sel: '#dz-r [data-mc="pass"]', text: '*PASS* finds the open man. You can also tap the bubble over a teammate\'s head to pick who gets it.' });
    }
    if (name === 'g_off') add({ who: 'coach', sel: '#dz-r', text: 'No ball? Don\'t stand there. *CALL* for it when you\'re open, set a *SCREEN* for a teammate, or *CUT* to the rim.' });
    if (name === 'g_def') add({ who: 'coach', sel: '#dz-r', text: 'Defense. Use the circle to stay between your man and the rim. *BLOCK* gets your hands up on a shot. *STEAL* lights up when the ball is on your side: reach then, not before.' });
    if (name === 'g_classic') add({ who: 'coach', text: (F.debut ? 'First one, ' + F.first + '. ' : '') + 'The game plays itself until the play comes to you. Then it slows down and the controls come up: the circle to dribble and drive, *SHOOT* to shoot.' });
    // ---- the locker room after game two: the best player on the team
    if (name === 'star') {
      var last = null; (st.schedule || []).forEach(function (g) { if (g.played && g.result) last = g; });
      var dl = null; try { dl = HR.Days && HR.Days.ensure ? HR.Days.ensure(st).last : null; } catch (er) { dl = null; }
      var pts = e.pts != null ? e.pts : dl && !dl.sat && dl.pts != null ? dl.pts : null, win = last && last.result ? !!last.result.win : null;
      add({ who: 'star', text: '*' + F.first + '.* Two games in the league. Look at you.' });
      add({ who: 'star', text: pts != null && pts >= 15 ? 'You gave them ' + pts + ' tonight. People noticed.' : win ? 'We got the win. That is all anybody remembers.' : 'Rough night. Don\'t carry it home. You\'re on TV now either way.' });
      add({ who: 'star', text: 'You are *famous* now, rook.' + (F.fans >= 1000 ? ' ' + bigN(F.fans) + ' people follow you and it has been two games.' : '') });
      add({ who: 'star', text: 'So it\'s time you started talking to *famous women*. Give me your phone.' });
    }
    if (name === 'findr') {
      var who = T.seen && T.seen.star && !T.seen.findr ? 'star' : null;
      var capN = (HR.Love && +HR.Love.max) || 4, capW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][capN] || String(capN);
      add({ who: who, sel: '.fd-logo', inside: '.lv', text: who ? 'This is *Findr*. Everybody on here is somebody.' : 'You found *Findr*. Everybody on here is somebody: models, singers, actresses, athletes.' });
      add({ who: who, sel: '.fd-card:not(.under) .fd-pic', inside: '.lv', text: 'Swipe *right* if you like her and *left* if you don\'t. Tap the photo to see more of her.' });
      add({ who: who, sel: '.fd-card:not(.under) .fd-tags', inside: '.lv', text: 'This tag is your *odds* with her. More fans and more fame mean better odds, so the best thing you can do for your love life is hoop.' });
      add({ who: who, sel: '.fd-card:not(.under) .fd-m2', inside: '.lv', text: 'Her fame, her followers, what she\'s worth. Some of them are a much bigger deal than you are. For now.' });
      add({ who: who, sel: '.fd-btns', inside: '.lv', text: 'Or use the buttons: pass, like, and the star is a *super like*. You only get one of those a day.' });
      add({ who: who, sel: '.fd-sw', inside: '.lv', text: 'Swipes run out and come back on your next off day. You can keep up to ' + capW + ' conversations going at once.' });
      add({ who: who, sel: '.lv-tabs', inside: '.lv', text: 'When you match, she texts you in *Messages*, on your phone. The dates you plan go in *DATES*. If you book one, show up.' });
      add({ who: who, inside: '.lv', text: (who ? 'That\'s it. ' : 'That\'s Findr. ') + (isBrowser && HR.Phone ? 'It\'s on your phone any day you want it. ' : '') + 'Just don\'t let it get in the way of your game' + (who ? ', rook.' : '.') });
    }
    return s;
  }

  // ====================================================================================================== browser only
  function q(sel, root) { try { return (root || appEl()).querySelector(sel); } catch (e) { return null; } }
  function appEl() { return (A && A.app && A.app()) || document.getElementById('app') || document.body; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  var CSS = [
    '.tr-root{position:absolute;inset:0;z-index:120;touch-action:none;-webkit-user-select:none;user-select:none;font-family:var(--bd);--tg:#ffd23f}',
    '.tr-root.in-cine{z-index:6}',
    '.tr-hole{position:absolute;left:50%;top:50%;width:0;height:0;border-radius:8px;box-shadow:0 0 0 2400px rgba(9,8,24,.76);pointer-events:none;transition:left .32s cubic-bezier(.2,.8,.2,1),top .32s cubic-bezier(.2,.8,.2,1),width .32s cubic-bezier(.2,.8,.2,1),height .32s cubic-bezier(.2,.8,.2,1)}',
    '.tr-hole.snap{transition:none}',
    '.tr-hole i{position:absolute;inset:-3px;border:3px solid var(--tg);border-radius:10px;box-shadow:0 0 0 2px #0a0918,0 0 18px rgba(255,210,63,.55);opacity:0;transition:opacity .2s}',
    '.tr-hole.on i{opacity:1;animation:trPulse 1.5s ease-in-out infinite}',
    '.tr-hole.tap i{border-color:#7af0a8;box-shadow:0 0 0 2px #0a0918,0 0 22px rgba(122,240,168,.8);animation:trTap .7s ease-in-out infinite}',
    '.tr-root.nodim .tr-hole{box-shadow:none}',
    '.tr-hint{position:absolute;transform:translate(-50%,0);font:14px/1 var(--bd);color:#0a0918;background:#7af0a8;padding:6px 8px;border:2px solid #0a0918;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .2s;animation:trBob .7s ease-in-out infinite}',
    '.tr-hint.on{opacity:1}',
    '.tr-box{position:absolute;left:10px;right:10px;top:0;display:grid;grid-template-columns:auto 1fr;gap:0 10px;align-items:start;padding:12px 12px 8px;background:#1b1838;border:3px solid #0a0918;box-shadow:inset 0 0 0 2px var(--tg),0 6px 0 rgba(0,0,0,.45);color:#f4f1ff;opacity:0;transform:translateY(8px);transition:top .32s cubic-bezier(.2,.8,.2,1),opacity .18s,transform .18s}',
    '.tr-box.on{opacity:1;transform:none}',
    '.tr-box.noface{grid-template-columns:1fr}',
    '.tr-face{grid-row:1 / span 2;width:68px;height:68px;background:linear-gradient(#3a3566,#1a1733);border:3px solid #0a0918;box-shadow:inset 0 0 0 2px var(--tc,#ffd23f);overflow:hidden;position:relative;margin-top:-26px}',
    '.tr-face img{position:absolute;left:50%;bottom:0;transform:translateX(-50%);image-rendering:pixelated;display:block}',
    '.tr-box.noface .tr-face{display:none}',
    '.tr-nm{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px;min-width:0}',
    '.tr-nm b{font:9px/1.3 var(--hd);color:var(--tg);letter-spacing:.5px}.tr-nm small{font:13px/1.3 var(--bd);color:#9d97c9;letter-spacing:.5px}',
    '.tr-box.noface .tr-nm{display:none}',
    '.tr-tx{grid-column:2;margin:5px 0 0;font:600 16px/1.32 var(--bd);min-height:63px;color:#f4f1ff}',
    '.tr-box.noface .tr-tx{grid-column:1;margin-top:0;min-height:42px}',
    '.tr-tx em{font-style:normal;color:var(--tg)}',
    '.tr-ft{grid-column:1 / -1;display:flex;align-items:center;gap:10px;margin-top:6px;min-height:22px}',
    '.tr-ft .n{font:13px var(--bd);color:#6f6a9c}',
    '.tr-skip{margin-left:auto;background:none;border:0;padding:6px 4px;font:13px var(--bd);color:#8f8ab8;letter-spacing:.5px;cursor:pointer}',
    '.tr-skip.sure{color:#ff7a6a}',
    '.tr-go{font:14px var(--bd);color:#0a0918;background:var(--tg);padding:5px 7px;border:2px solid #0a0918;opacity:0;transition:opacity .15s}',
    '.tr-go.on{opacity:1;animation:trBlink 1s steps(2) infinite}',
    '.tr-skip + .tr-go{margin-left:0}.tr-ft .tr-go:nth-child(2){margin-left:auto}',
    '.tr-box.agent .tr-tx em{animation:trGlow 1.1s ease-in-out infinite;font-weight:800}',
    // the home screen: a place the GM has not shown you yet
    '.dk.tr-new::after{content:"";position:absolute;left:8px;top:8px;z-index:2;width:9px;height:9px;background:#ffd23f;box-shadow:0 0 0 2px #0a0918,0 0 8px #ffd23f;animation:trBlink 1s steps(2) infinite}',
    // the locker room after game two
    'body.tr-cine{--stage-h:100%}',
    '.tr-lk{position:absolute;inset:0;z-index:118;pointer-events:auto;background:linear-gradient(rgba(9,8,24,0) 40%,rgba(9,8,24,.85) 100%)}',
    '.tr-lk .bars{position:absolute;left:0;right:0;height:9%;background:#000}.tr-lk .bars.t{top:0}.tr-lk .bars.b{bottom:0}',
    '.tr-lk .cap{position:absolute;left:0;right:0;top:calc(9% + 14px);text-align:center;font:14px/1.6 var(--bd);color:#ffd23f;letter-spacing:1px;text-shadow:2px 2px 0 #0a0918;opacity:0;transition:opacity .6s}',
    '.tr-lk .cap.on{opacity:1}.tr-lk .cap b{display:block;font-size:12px;color:#fff}',
    '.tr-lk .star{position:absolute;right:-70%;bottom:30%;width:62%;image-rendering:pixelated;transition:right .9s cubic-bezier(.2,.8,.2,1);filter:drop-shadow(0 8px 0 rgba(0,0,0,.4))}',
    '.tr-lk .star.in{right:4%}',
    '.tr-lk .phone{position:absolute;left:50%;bottom:-70%;width:54%;aspect-ratio:9/17;transform:translateX(-50%) rotate(-6deg);background:#0b0a1c;border:4px solid #2a2650;border-radius:22px;box-shadow:0 0 0 3px #0a0918,0 14px 0 rgba(0,0,0,.45);transition:bottom .8s cubic-bezier(.2,.8,.2,1),transform .8s;display:flex;align-items:center;justify-content:center;overflow:hidden}',
    '.tr-lk .phone.in{bottom:16%;transform:translateX(-50%) rotate(0)}',
    '.tr-lk .phone::before{content:"";position:absolute;top:8px;left:50%;width:34%;height:8px;transform:translateX(-50%);background:#2a2650;border-radius:6px}',
    '.tr-lk .phone span{font:700 34px/1 var(--bd);color:#fff;letter-spacing:-1px;opacity:0;transform:scale(.6);transition:opacity .4s .7s,transform .4s .7s}',
    '.tr-lk .phone.in span{opacity:1;transform:none}.tr-lk .phone i{position:absolute;inset:0;background:linear-gradient(160deg,#ff5aa8,#ff7a4e);opacity:0;transition:opacity .5s .5s}.tr-lk .phone.in i{opacity:1}.tr-lk .phone span{position:relative}',
    '@keyframes trPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.025)}}',
    '@keyframes trTap{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}',
    '@keyframes trBob{0%,100%{margin-top:0}50%{margin-top:5px}}',
    '@keyframes trBlink{0%{opacity:1}50%{opacity:.35}}',
    '@keyframes trGlow{0%,100%{text-shadow:0 0 0 rgba(255,210,63,0)}50%{text-shadow:0 0 12px rgba(255,210,63,.9)}}',
    '@media (prefers-reduced-motion: reduce){.tr-hole,.tr-box{transition:none}}'
  ].join('\n');
  function css() { if (!isBrowser || document.getElementById('tr-css')) return; var c = document.createElement('style'); c.id = 'tr-css'; c.textContent = CSS; document.head.appendChild(c); }

  // ------------------------------------------------------------------ heads (the GM, the coach, your best teammate)
  var HEADS = {};
  function cropURL(c, x, y, w, h, k) {
    try {
      var o = document.createElement('canvas'); o.width = w * k; o.height = h * k;
      var g = o.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, x, y, w, h, 0, 0, w * k, h * k);
      return o.toDataURL();
    } catch (e) { return ''; }
  }
  function headOf(kind, p, team) {
    var S = HR.Sprites, kit = { primary: (team && team.primary) || '#ff5a4e', secondary: (team && team.secondary) || '#f4f1ff', number: (p && p.number) || 0 };
    var key = kind + JSON.stringify([p && p.look, kit]); if (HEADS[key]) return HEADS[key];
    var out = { a: '', b: '', w: 60 };
    try {
      if (kind === 'star' && S && S.bust) {
        var b0 = S.bust(p.look || {}, kit, 'smile'), b1 = S.bust(p.look || {}, kit, 'open');
        out.a = cropURL(b0, 4, 0, 82, 84, 1); out.b = cropURL(b1, 4, 0, 82, 84, 1); out.w = 64; out.full = b0.toDataURL();
      } else if (kind === 'gm' && S && S.draftFig) {
        var f0 = S.draftFig('exec', p.look || {}, kit, 'idle', 0), f1 = S.draftFig('exec', p.look || {}, kit, 'talk', 1), f2 = S.draftFig('exec', p.look || {}, kit, 'talk', 0);
        var cw = Math.min(f0.width, 26), cx = Math.round((f0.width - cw) / 2);
        out.a = cropURL(f2, cx, 0, cw, 24, 3); out.b = cropURL(f1, cx, 0, cw, 24, 3); out.w = cw * 3;
      } else if (kind === 'coach' && S && S.figure) {
        var c0 = S.figure('coach', p.look || {}), w0 = Math.min(c0.width, 26), x0 = Math.round((c0.width - w0) / 2);
        out.a = out.b = cropURL(c0, x0, 0, w0, 24, 3); out.w = w0 * 3;
      }
    } catch (e) { out.a = out.b = ''; }
    HEADS[key] = out; return out;
  }
  function cast(st) {
    var F = facts(st), C = {};
    if (F.gm) C.gm = { name: F.gm.name || 'General Manager', sub: 'GENERAL MANAGER', pitch: 150 + hash(F.gm.name) % 70, head: headOf('gm', F.gm, F.team), tc: F.team.primary };
    if (F.coach) C.coach = { name: F.coach.name || 'Coach', sub: 'HEAD COACH', pitch: 120 + hash(F.coach.name) % 50, head: headOf('coach', F.coach, F.team), tc: F.team.primary };
    if (F.star) C.star = { name: F.star.name, sub: (F.star.pos || '') + (F.star.ovr ? ' · ' + Math.round(F.star.ovr) + ' OVR' : ''), pitch: 150 + hash(F.star.name) % 60, head: headOf('star', F.star, F.team), tc: F.team.primary, p: F.star };
    return C;
  }

  // ------------------------------------------------------------------ the box: a spotlight, a head, a typed line
  // play(steps, o) -> Promise<'done' | 'skip' | 'abort'>. o: { host, cast, skip: 'all' | 'scene' | null, dim, cls, onTalk }
  function resolveSel(sel) {
    if (!sel) return [];
    var list = Array.isArray(sel) ? sel : [sel], out = [];
    list.forEach(function (s) {
      var e = null;
      if (s === '@watch') { [].some.call(appEl().querySelectorAll('.sec'), function (x) { if (/PLAYER TO WATCH/.test(x.textContent)) { e = x.nextElementSibling; return true; } return false; }); }
      else e = q(s);
      if (e && HR.UI && HR.UI.reveal) HR.UI.reveal(e);   // v112: the card may be on another page of the tab
      if (e && e.offsetParent !== null && e.getBoundingClientRect().width > 0) out.push(e);
    });
    return out;
  }
  function scroller(e) {
    for (var p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      var oy = getComputedStyle(p).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 4) return p;
    }
    return null;
  }
  // one glide per list at a time: a newer one (or anything else that moves the list, like a tab opening) ends the old one
  function glide(sc, to, ms) {
    to = clamp(to, 0, sc.scrollHeight - sc.clientHeight); var from = sc.scrollTop, t0 = performance.now(), id = sc._trGlide = (sc._trGlide || 0) + 1, at = from;
    if (Math.abs(to - from) < 3) return;
    (function f(now) {
      if (sc._trGlide !== id || !sc.isConnected || Math.abs(sc.scrollTop - at) > 2) return;
      var u = clamp((now - t0) / ms, 0, 1), k = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      sc.scrollTop = from + (to - from) * k; at = sc.scrollTop;
      if (u < 1) requestAnimationFrame(f);
    })(t0);
  }
  function play(steps, o) {
    o = o || {}; css();
    if (RUN) RUN.end('abort');
    steps = (steps || []).filter(Boolean);
    var host = o.host || appEl(), root = el('div', 'tr-root' + (o.dim === false ? ' nodim' : '') + (o.cls ? ' ' + o.cls : ''));
    root.innerHTML = '<div class="tr-hole snap"><i></i></div><div class="tr-hint"></div>' +
      '<div class="tr-box"><div class="tr-face"><img alt=""></div><div class="tr-nm"><b></b><small></small></div><p class="tr-tx"></p>' +
      '<div class="tr-ft"><span class="n"></span>' + (o.skip ? '<button type="button" class="tr-skip">' + (o.skip === 'all' ? 'SKIP TUTORIAL' : 'SKIP \u203a') + '</button>' : '') + '<span class="tr-go">TAP \u203a</span></div></div>';
    host.appendChild(root);
    var hole = root.firstChild, hint = root.children[1], box = root.children[2], face = box.querySelector('.tr-face img'), nmB = box.querySelector('.tr-nm b'), nmS = box.querySelector('.tr-nm small'),
      tx = box.querySelector('.tr-tx'), num = box.querySelector('.n'), go = box.querySelector('.tr-go'), skipB = box.querySelector('.tr-skip');
    var i = -1, step = null, chars = [], shown = 0, typing = 0, alive = true, raf = 0, resolveP, who = null, t0 = 0, waiting = 0, armed = false, pan = null, mouth = 0, total = steps.length, moved = [], from = steps.some(function (x) { return x.at; }) && HR.UI && HR.UI.at ? HR.UI.at() : null;
    // every list a chapter scrolls goes back to where it was when the chapter is over (a tab is left at its top)
    function keep(sc) { if (sc && !moved.some(function (m) { return m.el === sc; })) moved.push({ el: sc, top: sc.scrollTop }); }
    var Snd = (A && A.Snd) || o.Snd || null;
    function parse(t) { var out = [], em = false; String(t).split('').forEach(function (ch) { if (ch === '*') { em = !em; return; } out.push([ch, em]); }); return out; }
    function draw() {
      var h = '', em = false;
      for (var k = 0; k < shown; k++) { var c = chars[k]; if (c[1] !== em) { h += c[1] ? '<em>' : '</em>'; em = c[1]; } h += esc(c[0]); }
      if (em) h += '</em>';
      // the rest of the line is there but invisible, so the box never changes size while it types
      var rest = ''; for (var r = shown; r < chars.length; r++) rest += esc(chars[r][0]);
      tx.innerHTML = h + (rest ? '<span style="visibility:hidden">' + rest + '</span>' : '');
    }
    function talk(on) { if (o.onTalk) { try { o.onTalk(on, step); } catch (e) { /* the scene is gone */ } } }
    function typeEnd() { clearInterval(typing); typing = 0; shown = chars.length; draw(); go.classList.add('on'); if (who && who.head) face.src = who.head.a; talk(false); arm(); }
    function arm() { armed = true; if (step && step.need === 'tap') { hole.classList.add('tap'); hint.textContent = step.hint || 'TAP HERE'; hint.classList.add('on'); go.classList.remove('on'); } }
    function targets() { return step && step.sel ? resolveSel(step.sel) : []; }
    function rectOf(list) {
      if (!list.length) return null;
      var a = host.getBoundingClientRect(), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      list.forEach(function (e) { var r = e.getBoundingClientRect(); x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); });
      var pad = step.pad != null ? step.pad : 5;
      x0 = clamp(x0 - a.left - pad, 2, a.width - 2); x1 = clamp(x1 - a.left + pad, 2, a.width - 2); y0 = clamp(y0 - a.top - pad, 2, a.height - 2); y1 = clamp(y1 - a.top + pad, 2, a.height - 2);
      if (x1 - x0 < 8 || y1 - y0 < 8) return null;
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    function layout() {
      if (!alive) return;
      raf = requestAnimationFrame(layout);
      var a = host.getBoundingClientRect(), R = rectOf(targets()), bh = box.offsetHeight || 120, top;
      if (R) {
        hole.style.left = R.x + 'px'; hole.style.top = R.y + 'px'; hole.style.width = R.w + 'px'; hole.style.height = R.h + 'px'; hole.classList.add('on');
        var below = a.height - (R.y + R.h), above = R.y, gap = 40;
        if (step.pos === 'top') top = 44; else if (step.pos === 'bot') top = a.height - bh - 18;
        else if (above >= bh + 16 + 64) top = R.y - bh - 16;                      // above it when there is room: the page under the target stays readable
        else if (below >= bh + gap + 8) top = R.y + R.h + gap;
        else top = below > above ? a.height - bh - 14 : 64;
        hint.style.left = clamp(R.x + R.w / 2, 60, a.width - 60) + 'px'; hint.style.top = (R.y + R.h + 8 > a.height - 30 ? R.y - 30 : R.y + R.h + 8) + 'px';
      } else {
        hole.style.left = a.width / 2 + 'px'; hole.style.top = a.height / 2 + 'px'; hole.style.width = '0px'; hole.style.height = '0px'; hole.classList.remove('on');
        top = step && step.pos === 'top' ? 44 : step && step.pos === 'mid' ? (a.height - bh) / 2 : a.height - bh - (o.low != null ? o.low : 96);
      }
      top = clamp(top, 34, a.height - bh - 8);
      box.style.top = Math.round(top) + 'px';
      if (hole.classList.contains('snap')) { void hole.offsetWidth; hole.classList.remove('snap'); }
      if (pan && pan.el.isConnected) { var u = clamp((performance.now() - pan.t0) / pan.ms, 0, 1), k = u < 0.55 ? u / 0.55 : 1 - (u - 0.55) / 0.45; pan.el.scrollTop = pan.from + pan.dist * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2); }
    }
    function enter() {
      step = steps[i]; armed = false; t0 = performance.now(); pan = null;
      hole.classList.remove('tap'); hint.classList.remove('on'); go.classList.remove('on');
      if (step.before) { try { step.before(); } catch (e) { /* cosmetic */ } }
      // bring the target into the middle of its list
      var tg = targets();
      if (tg.length) {
        var sc = scroller(tg[0]);
        if (sc) { keep(sc); var sr = sc.getBoundingClientRect(), r0 = tg[0].getBoundingClientRect(), r1 = tg[tg.length - 1].getBoundingClientRect(), h = r1.bottom - r0.top; glide(sc, sc.scrollTop + (r0.top - sr.top) - Math.max(10, (sr.height - h) / 2), 520); }
      }
      if (step.pan) { var pe = q(step.pan); keep(pe); if (pe) pan = { el: pe, from: pe.scrollTop, dist: Math.min(520, Math.max(0, pe.scrollHeight - pe.clientHeight)), t0: performance.now() + 500, ms: 5200 }; }
      who = step.who && o.cast ? o.cast[step.who] || null : null;
      box.classList.toggle('noface', !who); box.classList.toggle('agent', /\*agent\*/.test(step.text));
      if (who) { nmB.textContent = String(who.name).toUpperCase(); nmS.textContent = who.sub || ''; if (who.head && who.head.a) { face.src = who.head.a; face.style.width = who.head.w + 'px'; } else face.removeAttribute('src'); box.style.setProperty('--tc', who.tc || '#ffd23f'); }
      num.textContent = total > 1 ? (i + 1) + ' / ' + total : '';
      chars = parse(step.text); shown = 0; draw(); box.classList.add('on');
      clearInterval(typing); talk(true);
      typing = setInterval(function () {
        if (!alive) return;
        shown = Math.min(chars.length, shown + 2);
        var c = chars[shown - 1];
        if (who && who.head && who.head.b && (mouth++ % 3 === 0)) face.src = (mouth % 6 < 3) ? who.head.b : who.head.a;
        if (Snd && Snd.voice && c && /\w/.test(c[0]) && shown % 4 === 0) { try { Snd.voice(c[1], who ? who.pitch : 200, 0.08); } catch (e) { /* muted */ } }
        draw();
        if (shown >= chars.length) typeEnd();
      }, o.fast ? 8 : 26);
    }
    function ok(s) { if (!s) return false; if (s.when && !s.when()) return false; if (s.sel && !s.wait) { var keep = step; step = s; var has = resolveSel(s.sel).length > 0; step = keep; return has; } return true; }
    function next() {
      if (!alive) return;
      clearTimeout(waiting);
      for (i++; i < steps.length; i++) {
        var s = steps[i];
        if (s.at && HR.UI && HR.UI.at && HR.UI.at() !== s.at) HR.UI.openSub(s.at);   // walk there first
        if (s.wait) {   // something has to be on the screen first (Tweeter opening); give it a few seconds, then move on
          var tries = 0; box.classList.remove('on'); hole.classList.remove('on', 'tap'); hint.classList.remove('on');
          (function poll() { if (!alive) return; var good = false; try { good = !!s.wait(); } catch (e) { good = false; } if (good && (!s.sel || resolveSel(s.sel).length)) return enter(); if (++tries > 40) return next(); waiting = setTimeout(poll, 100); })();
          return;
        }
        if (ok(s)) return enter();
      }
      end('done');
    }
    function end(how) {
      if (!alive) return; alive = false;
      cancelAnimationFrame(raf); clearInterval(typing); clearTimeout(waiting); talk(false);
      root.removeEventListener('click', onClick);
      if (root.parentNode) root.remove();
      pan = null;
      if (from && HR.UI.at() !== from) HR.UI.openSub(from);   // and you are back where he found you
      moved.forEach(function (m) { if (!m.el.isConnected) return; if (how === 'done') glide(m.el, m.top, 420); else { m.el._trGlide = (m.el._trGlide || 0) + 1; m.el.scrollTop = m.top; } });
      if (RUN === R) RUN = null;
      resolveP(how || 'done');
    }
    function onClick(e) {
      e.stopPropagation(); e.preventDefault();
      if (!alive || !step) return;
      if (skipB && e.target === skipB) {
        if (o.skip === 'scene' || skipB.classList.contains('sure')) { if (Snd) Snd.play('tap'); return end('skip'); }
        skipB.classList.add('sure'); skipB.textContent = 'SKIP IT ALL? TAP AGAIN'; setTimeout(function () { if (alive) { skipB.classList.remove('sure'); skipB.textContent = 'SKIP TUTORIAL'; } }, 2600); return;
      }
      if (typing) { typeEnd(); return; }
      if (performance.now() - t0 < 260 || !armed) return;
      if (step.need === 'tap') {
        var R = rectOf(targets()), a = host.getBoundingClientRect(), x = e.clientX - a.left, y = e.clientY - a.top;
        if (!R) return next();
        if (x < R.x - 6 || x > R.x + R.w + 6 || y < R.y - 6 || y > R.y + R.h + 6) { hint.classList.remove('on'); void hint.offsetWidth; hint.classList.add('on'); if (Snd) Snd.play('tick'); return; }
        armed = false; hole.classList.remove('tap', 'on'); hint.classList.remove('on'); box.classList.remove('on');
        var t = step.click ? q(step.click) : targets()[0];
        try { if (t) t.click(); } catch (er) { /* the screen moved on */ }
        var n = 0; (function poll() { if (!alive) return; var done = true; try { done = !step.until || !!step.until(); } catch (er) { done = true; } if (done || ++n > 30) return next(); waiting = setTimeout(poll, 90); })();
        return;
      }
      if (Snd) Snd.play('tap');
      next();
    }
    root.addEventListener('click', onClick);
    var R = RUN = { root: root, end: end, o: o };
    var P = new Promise(function (res) { resolveP = res; });
    raf = requestAnimationFrame(layout);
    next();
    return P;
  }

  // ------------------------------------------------------------------ the contract: "you're gonna need an agent"
  function contract(ctx) {
    if (!isBrowser) return null;
    var steps = script({ player: {}, league: {} }, 'contract', { salary: ctx.salary });
    return play(steps, { host: ctx.app || appEl(), skip: null, Snd: ctx.Snd, fast: false });
  }

  // ------------------------------------------------------------------ the GM's office, inside the welcome cinematic
  function gmHold(st) {
    var T = tourOf(st); if (!T || T.gm || !isBrowser) return null;
    return {
      run: function (h) {
        var C = cast(st), lines = gmLines(st, h.view).map(function (l) { return { who: 'gm', text: l.text, pose: l.pose }; });
        T.gm = 1; persist();   // marked as he starts: a reload does not play the cinematic again either
        return play(lines, { host: h.root, cast: C, skip: 'scene', dim: false, cls: 'in-cine', low: 70,
          onTalk: function (on, s) { try { h.gm(on ? (s && s.pose) || 'talk' : 'idle'); } catch (e) { /* no 3D */ } } });
      }
    };
  }

  // ------------------------------------------------------------------ the hub: a chapter for every place, the first time
  function clear(e) {
    if (!e) return false;
    var r = e.getBoundingClientRect(); if (r.width < 20 || r.height < 20) return false;
    var t = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 60));
    return !!t && (e === t || e.contains(t));
  }
  function tabDots(T) {
    CHAPTERS.forEach(function (k) {
      var b = k !== 'today' && document.getElementById('tab-' + k), on = !!(T && (T.seen.today || T.seen.off) && !T.seen[k]);
      if (b && b.classList.contains('tr-new') !== on) b.classList.toggle('tr-new', on);
    });
  }
  function chapter(st, name, env) {
    var T = tourOf(st); if (!T) return Promise.resolve('skip');
    var steps = script(st, name, env), allSeen = function () { return CHAPTERS.every(function (c) { return T.seen[c]; }); };
    return play(steps, { cast: cast(st), skip: 'all' }).then(function (how) {
      if (how === 'skip') { stop(st); tabDots(null); return how; }
      var was = allSeen(); mark(st, name === 'today' && q('.od-w') ? 'off' : name);
      if (name === 'off') mark(st, 'today');
      tabDots(tourOf(st));
      if (!was && T.seen && allSeen() && !T.seen.outro) { T.seen.outro = 1; persist(); return play(script(st, 'done'), { cast: cast(st), skip: null }); }
      return how;
    });
  }
  function hubTick(st, T) {
    var body = q('#hub-body'); if (!body || !clear(body) || !clear(q('#topbar')) || !HR.UI || !HR.UI.at) return;
    var tab = HR.UI.door(); if (!tab) return;   // he waits for you on the first page of a place, not in the middle of it
    tabDots(T);
    if (tab === 'today') {
      var off = !!q('.od-w', body);
      if (off && !T.seen.off) return void chapter(st, 'off');
      if (!off && !T.seen.today) { if (!q('.gamecard', body)) return; return void chapter(st, 'today'); }
      return;
    }
    if (!T.seen.today && !T.seen.off) return;                      // the home screen comes first
    if (CHAPTERS.indexOf(tab) >= 0 && !T.seen[tab]) chapter(st, tab);
  }

  // ------------------------------------------------------------------ the first game: the coach, one thing at a time
  var GM_STEPS = ['g_intro', 'g_ball', 'g_off', 'g_def'];
  function gameTick(st, T) {
    var g = A.game && A.game(); if (!g || !g.live || g.ended || g.street || g.exh || g.tut || g.allstar || g.attend || g.paused || !g.M) return;
    if (q('.modal-bg') || q('.sheet.on')) return;
    var M = g.M, us = null; try { us = M.userState(); } catch (e) { us = null; }
    var G_ = T.g || (T.g = {});
    var say = function (name) {
      var steps = script(st, name); G_[name] = 1;
      A.pause(true);
      play(steps, { cast: cast(st), skip: 'all' }).then(function (how) {
        A.pause(false); G_.at = Date.now();
        if (how === 'skip') { stop(st); return; }
        if (GM_STEPS.every(function (k) { return G_[k]; }) || G_.g_classic) mark(st, 'game'); else persist();
      });
    };
    if (!g.mc) { if (!G_.g_classic && M.phase === 'live') say('g_classic'); return; }
    var lu = q('#lineups'); if (lu && !lu.classList.contains('out')) return;
    if (!q('#dcirc')) return;
    if (!G_.g_intro) return say('g_intro');
    if (M.phase !== 'live' || Date.now() - (G_.at || 0) < 2200) return;   // a breath between two lessons: play a little first
    if (us === 'ball' && !G_.g_ball && q('#dz-r [data-arg="shoot"]')) return say('g_ball');
    if (us === 'off' && !G_.g_off && q('#dz-r [data-mc="call"]')) return say('g_off');
    if (us === 'def' && !G_.g_def && q('#dz-r [data-mc="block"]')) return say('g_def');
  }

  // ------------------------------------------------------------------ after game two: the locker room, the phone, Findr
  function openFindr() {
    try {
      if (HR.Phone && HR.Phone.app) { HR.Phone.app('findr'); return true; }
      if (HR.LoveUI && HR.LoveUI.open) { HR.LoveUI.open('findr'); return true; }
    } catch (e) { console.warn('tour findr', e); }
    return false;
  }
  function afterGame(go, info) {
    var st = A && A.st && A.st(), T = tourOf(st);
    if (!isBrowser || !T || !info || !info.career || T.seen.findr || T.seen.star || played(st) < 2 || !(HR.LoveUI || HR.Phone) || st.phase !== 'regular') return go();
    var C = cast(st); if (!C.star) return go();
    busy = true; css();
    T.seen.star = 1; persist();
    try { A.locker(); } catch (e) { console.warn('tour locker', e); }
    document.body.classList.add('tr-cine');
    var lk = el('div', 'tr-lk', '<div class="bars t"></div><div class="bars b"></div><div class="cap">AFTER THE GAME<b>THE LOCKER ROOM</b></div>' +
      (C.star.head.full ? '<img class="star" alt="" src="' + C.star.head.full + '">' : '') + '<div class="phone"><i></i><span>findr</span></div>');
    appEl().appendChild(lk);
    var starI = lk.querySelector('.star'), phone = lk.querySelector('.phone'), capE = lk.querySelector('.cap');
    setTimeout(function () { capE.classList.add('on'); }, 200);
    setTimeout(function () { capE.classList.remove('on'); if (starI) starI.classList.add('in'); if (A.Snd) A.Snd.play('whoosh'); }, 1900);
    var finish = function (open) {
      if (lk.parentNode) lk.remove(); document.body.classList.remove('tr-cine'); busy = false;
      try { go(); } catch (e) { console.warn('tour go', e); }
      if (open && tourOf(st)) setTimeout(function () { if (!openFindr()) mark(st, 'findr'); }, 350);
    };
    setTimeout(function () {
      play(script(st, 'star', { pts: info.pts }), { cast: C, skip: 'all', dim: false, low: 60 }).then(function (how) {
        if (how === 'skip') { stop(st); return finish(false); }
        if (starI) starI.classList.remove('in');
        phone.classList.add('in'); if (A.Snd) A.Snd.play('shimmer');
        setTimeout(function () { finish(true); }, 2100);
      });
    }, 2700);
  }
  function findrTick(st, T) {
    var logo = q('.fd-logo'); if (!logo || !clear(logo)) return false;
    if (!q('.fd-card') && !q('.fd-empty')) return false;
    play(script(st, 'findr'), { cast: cast(st), skip: 'all' }).then(function (how) { if (how === 'skip') stop(st); else mark(st, 'findr'); });
    return true;
  }

  // ------------------------------------------------------------------ the watcher: what is on the screen right now?
  function tick() {
    if (!A || RUN || busy) return;
    var st = null; try { st = A.st(); } catch (e) { st = null; }
    var T = tourOf(st);
    if (!T || !st.player || st.commish) { if (document.querySelector('.dk.tr-new')) tabDots(null); return; }
    if (q('.ar-root') || q('.modal-bg') || q('.cs') || q('#hr-awards') || q('.dn-white')) return;
    var b = document.body.classList;
    if (b.contains('mode-game')) { if (!T.seen.game) gameTick(st, T); return; }
    if (!T.seen.findr && findrTick(st, T)) return;
    if (b.contains('mode-hub')) hubTick(st, T);
  }
  function init(api) {
    A = api; if (!isBrowser) return;
    css();
    setInterval(tick, 320);
    document.addEventListener('click', function () { setTimeout(tick, 80); }, true);
  }

  HR.Tour = { init: init, begin: begin, contract: contract, gmHold: gmHold, afterGame: afterGame, script: script, gmLines: gmLines, facts: facts, played: played, play: play,
    active: function () { return !!RUN || busy; }, _tick: tick, _stop: function () { if (RUN) RUN.end('abort'); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = HR.Tour;
})();
