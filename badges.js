// Hardwood Rivals — HR.Badges (v119, Shine: "add badges, clutch gene, one for contests being less effective on close outs,
// and more, without making composure, compassion and hustle useless or even intertwined").
// A badge is one thing a player does better than his ratings say, in one situation. 17 of them in four tiers (Bronze, Silver,
// Gold, Hall of Fame), and the Clutch Gene, which has no tiers: you have it or you don't.
//
// Where they come from (nothing is stored for anybody in the league, so every old save and every generated class has them):
//   his ratings      each badge reads the two or three ratings that feed it, so he earns it as he grows and loses it as he fades
//   his own knack    a fixed offset per badge from his id, so two men with the same ratings carry different badges
//   the gene         born with it: about 1 in 13, whoever he is and whatever his ratings
// Yours come from your ratings alone (no luck), and the gene is proven on the floor: GENE_GW game-winners, or GENE_MK clutch
// baskets while making at least GENE_PCT of them.
//
// Kept apart from the three intangibles on purpose. Nothing here reads composure, hustle or compassion, and none of them reads a badge:
//   composure   how much pressure takes away from (or steadies) every shot in a tight finish and in the playoffs
//   the gene    a lift of its own in the last minute of a tight game, on top of whatever composure does, and he wants the ball
//   hustle      loose balls and offensive boards: no badge touches a rebound or a loose ball
//   compassion  tired legs, tunnel vision and how long a career lasts: no badge touches those
// API: of(pl) -> { id: tier 1..4 }   weights(pl) -> { id: 0..1 }   list(pl) -> sorted for a card   next(pl, id)   edge(pl)
//      LIST, BY_ID, TIERS, GROUPS, svg(id, tier)
// Rules on numbers only, never on names. Plain script, no DOM; loads in Node for the tests.
(function () {
  'use strict';
  var HR = typeof window !== 'undefined' ? (window.HR = window.HR || {}) : {};
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function at(a, k) { var v = +(a && a[k]); return isFinite(v) && v > 0 ? v : 50; }
  function u01(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
  function bell(s) { return (u01(s + '~a') + u01(s + '~b') + u01(s + '~c') - 1.5) / 1.5; }   // -1..1, most of them small

  var TIERS = [null, { n: 'Bronze', c: '#cf8a52', w: 0.35 }, { n: 'Silver', c: '#ccd6e6', w: 0.6 }, { n: 'Gold', c: '#ffd23f', w: 0.8 }, { n: 'Hall of Fame', c: '#c08bff', w: 1 }];
  var GENE = { n: 'Gene', c: '#ff5a6e', w: 1 }, GENE_P = 0.075, GENE_GW = 3, GENE_MK = 25, GENE_PCT = 0.45;
  var KNACK = 13;   // how far his own knack moves a badge, in rating points
  var GROUPS = [['shoot', 'SHOOTING'], ['finish', 'FINISHING'], ['play', 'PLAYMAKING'], ['def', 'DEFENSE'], ['mind', 'BIG MOMENTS']];
  // from: the ratings that feed it and how much each counts (they add up to 1). bar: what it takes for each tier. The bars were
  // read off generated leagues from opening night to twelve summers on: about 1 rotation man in 8 has any one badge, fewer than
  // 1 in 100 has it at Hall of Fame level
  var LIST = [
    { id: 'closeout', g: 'shoot', name: 'Closeout Killer', from: { three: 0.5, mid: 0.25, ft: 0.25 }, bar: [82, 87, 91, 94], d: 'A defender still running at him bothers his jumper up to half as much. A man already set in his face counts in full.',
      ic: '..#######../.#.......#./#...###...#/#..#...#..#/#.#..#..#.#/#.#.###.#.#/#.#..#..#.#/#..#...#..#/#...###...#/.#.......#./..#######..' },
    { id: 'catch', g: 'shoot', name: 'Catch and Shoot', from: { three: 0.7, ft: 0.3 }, bar: [82, 87, 91, 96], d: 'Shoots better straight off a pass, before he puts the ball on the floor.',
      ic: '...###...../..#####..../..#####..../..#####..../...###...../.........../#.........#/##..#.#..##/.##.#.#.##./..#######../...#####...' },
    { id: 'creator', g: 'shoot', name: 'Shot Creator', from: { dribble: 0.45, mid: 0.3, three: 0.25 }, bar: [80, 86, 91, 96], d: 'Pull-ups, step-backs and fades: shots he makes for himself fall more.',
      ic: '......##.../.....####../......##.../....##...../..#####..../.#..##...../....###..../...#..#..../..#....#.../.#.....#.../##.....##..' },
    { id: 'range', g: 'shoot', name: 'Limitless Range', from: { three: 1 }, bar: [84, 88, 92, 96], d: 'Loses much less from well behind the line, out to the logo.',
      ic: '.........##/........###/.......##../......#..../.....#...../....#....../...#......./..#......../###......../####......./.##........' },
    { id: 'corner', g: 'shoot', name: 'Corner Specialist', from: { three: 0.85, perD: 0.15 }, bar: [82, 87, 90, 94], d: 'Shoots threes better from either corner.',
      ic: '###########/#.........#/#..#####..#/#.#.....#.#/#.#.....#.#/#.#.....#.#/#.#.....#.#/##.......##/##.......##/##.......##/###########' },
    { id: 'heat', g: 'shoot', name: 'Heat Check', from: { three: 0.4, mid: 0.3, layup: 0.3 }, bar: [80, 85, 89, 96], d: 'Two makes in a row and he gets hotter: every straight make after that helps the next shot, up to four. A miss cools him off.',
      ic: '.....#...../....##...../....###..../...####.#../..#####.##./..########./.####.####./.###...###./.###...###./..###.###../...#####...' },
    { id: 'poster', g: 'finish', name: 'Posterizer', from: { dunk: 0.8, layup: 0.2 }, bar: [80, 84, 89, 92], d: 'A body at the rim bothers his dunks less.',
      ic: '.#.......#./.##.....##./.###...###./..###.###../...#####.../....###..../...#####.../..#######../..#.#.#.#../..#.#.#.#../...#.#.#...' },
    { id: 'acrobat', g: 'finish', name: 'Acrobat', from: { layup: 0.7, dribble: 0.3 }, bar: [80, 85, 89, 92], d: 'Hangs and twists: contested layups bother him less.',
      ic: '....###..../..##...##../.#.......#./#..#...#..#/...##.##.../....###..../..#######../.#..###..#./....#.#..../...#...#.../..#.....#..' },
    { id: 'post', g: 'finish', name: 'Post Technician', from: { inside: 0.8, mid: 0.2 }, bar: [75, 80, 84, 89], d: 'Hooks and post fades fall more.',
      ic: '..####...../.#....#..../#......#.../#......#.../.......#.../......#..../.....#...../....#....../...######../..########./.##########' },
    { id: 'dimer', g: 'play', name: 'Dimer', from: { pass: 1 }, bar: [81, 87, 91, 96], d: 'A teammate who shoots right off his pass shoots better, and his passes are harder to pick off.',
      ic: '.........../##......##./##.......##/......#####/.########../......#####/##.......##/##......##./.........../.###...###./.###...###.' },
    { id: 'ankles', g: 'play', name: 'Ankle Breaker', from: { dribble: 1 }, bar: [83, 89, 93, 96], d: 'Defenders buy his dribble moves more often.',
      ic: '#....#...../##...##..../.##...##.../..##...##../...##...##./....##...##/...##...##./..##...##../.##...##.../##...##..../#....#.....' },
    { id: 'handle', g: 'play', name: 'Tight Handle', from: { dribble: 0.7, pass: 0.3 }, bar: [83, 88, 92, 96], d: 'Much harder to strip on the dribble.',
      ic: '...#####.../..#.....#../..#.....#../..#.....#../.#########./.#########./.####.####./.####.####./.#########./.#########./..#######..' },
    { id: 'wall', g: 'play', name: 'Brick Wall', from: { inside: 0.4, intD: 0.3, reb: 0.3 }, bar: [79, 84, 88, 93], d: 'His screens hold a defender up longer.',
      ic: '###########/#...#...#.#/###########/#.#...#...#/###########/#...#...#.#/###########/#.#...#...#/###########/#...#...#.#/###########' },
    { id: 'artist', g: 'def', name: 'Closeout Artist', from: { perD: 0.8, steal: 0.2 }, bar: [76, 81, 85, 89], d: 'Gets a real hand up even when he arrives on the run. The answer to a Closeout Killer.',
      ic: '..#.#.#..../..#.#.#.#../..#.#.#.#../..#.#.#.#../..#######../#.#######../#########../.########../..######.../..#####..../..#####....' },
    { id: 'rim', g: 'def', name: 'Rim Protector', from: { intD: 0.6, block: 0.4 }, bar: [78, 86, 89, 94], d: 'Shots at the basket are harder when he is the man there.',
      ic: '###########/#####.#####/####...####/####...####/#####.#####/#####.#####/#####.#####/.#########./.#########./..#######../....###....' },
    { id: 'glove', g: 'def', name: 'The Glove', from: { steal: 0.75, perD: 0.25 }, bar: [75, 79, 83, 92], d: 'Quicker hands on the ball: his reaches come up with it more.',
      ic: '....#.#..../..#.#.#..../..#.#.#..../..#.#.#..../..#####.#../..#####.#../..#######../...#####.../.........../...#####.../...#####...' },
    { id: 'lanes', g: 'def', name: 'Interceptor', from: { steal: 0.6, pass: 0.4 }, bar: [76, 82, 87, 93], d: 'Reads the passing lanes and picks off more of what goes through them.',
      ic: '.........../..#######../.#.......#./#...###...#/#..#####..#/#..#####..#/#..#####..#/#...###...#/.#.......#./..#######../...........' },
    { id: 'gene', g: 'mind', name: 'Clutch Gene', gene: true, d: 'Last minute, one or two baskets in it: he wants the ball, and he shoots better than he did all night, most of all when the shot ties it or wins it. You are born with it, or you prove it.',
      ic: '#.......#../##.....##../.###.###.../...###...../..##.##..../.##...##.../.##...##.../..##.##..../...###...../.###.###.../##.....##..' }
  ];
  var BY_ID = {}; LIST.forEach(function (b, i) { b.i = i; BY_ID[b.id] = b; });

  // who he is for his knacks: league players by id (+ seed), like his tendencies
  function idOf(pl) { return String(pl.id != null ? pl.id : pl.name || 'x') + ':' + (pl.seed || ''); }
  function mine(pl) { return !!(pl.isMe || pl.id === 'me'); }
  function raw(b, a) { var s = 0; for (var k in b.from) s += at(a, k) * b.from[k]; return s; }
  function score(pl, b) { return raw(b, pl.attrs) + (mine(pl) ? 0 : KNACK * bell(idOf(pl) + ':' + b.id)); }
  function tierAt(b, s) { var t = 0; while (t < 4 && s >= b.bar[t]) t++; return t; }
  function hasGene(pl) { return mine(pl) ? !!pl.gene : u01(idOf(pl) + ':gene') < GENE_P; }

  var CACHE = {}, CN = 0;
  function sig(pl) {
    var a = pl.attrs || {}, s = idOf(pl) + '|' + (mine(pl) ? 'm' + (pl.gene ? 1 : 0) : ''); for (var k in a) s += a[k] + ',';
    return s + (pl.bdOv ? JSON.stringify(pl.bdOv) : '');
  }
  // his badges: { id: tier }. The gene is tier 1. Cheap to call again
  function of(pl) {
    if (!pl || !pl.attrs) return {};
    var key = sig(pl), r = CACHE[key]; if (r) return r;
    if (++CN > 1200) { CACHE = {}; CN = 1; }
    r = CACHE[key] = {}; var ov = pl.bdOv || null;   // bdOv: set by hand in the Commissioner's editor
    LIST.forEach(function (b) {
      var t = ov && ov[b.id] != null ? clamp(Math.round(+ov[b.id]) || 0, 0, b.gene ? 1 : 4) : b.gene ? (hasGene(pl) ? 1 : 0) : tierAt(b, score(pl, b));
      if (t) r[b.id] = t;
    });
    return r;
  }
  function natural(pl) { if (!pl) return {}; var c = {}; for (var k in pl) if (k !== 'bdOv') c[k] = pl[k]; return of(c); }
  // how much of each badge he has, 0..1 (what the game multiplies by)
  function weights(pl) { var t = of(pl), o = {}; for (var k in t) o[k] = BY_ID[k].gene ? 1 : TIERS[t[k]].w; return o; }
  function tierOf(b, t) { return b.gene ? GENE : TIERS[t]; }
  // for a card: the gene first, then the best tiers
  function list(pl) {
    var t = of(pl);
    return Object.keys(t).map(function (k) { var b = BY_ID[k]; return { id: k, tier: t[k], b: b, T: tierOf(b, t[k]) }; })
      .sort(function (x, y) { return (y.b.gene ? 9 : y.tier) - (x.b.gene ? 9 : x.tier) || x.b.i - y.b.i; });
  }
  // the next tier of a badge: { tier, need } (points still missing in the ratings that feed it), null at the top or for the gene
  function next(pl, id) {
    var b = BY_ID[id]; if (!b || b.gene) return null;
    var s = score(pl, b), t = tierAt(b, s); if (t >= 4) return null;
    return { tier: t + 1, need: Math.max(1, Math.ceil(b.bar[t] - s)), from: t ? b.bar[t - 1] : b.bar[0] - 12, to: b.bar[t], at: s };
  }
  // your clutch record on the way to the gene. c: { gw, mk, ms }
  function geneProof(c) {
    c = c || {}; var gw = c.gw || 0, mk = c.mk || 0, n = mk + (c.ms || 0), pct = n ? mk / n : 0;
    return { ok: gw >= GENE_GW || (mk >= GENE_MK && pct >= GENE_PCT), gw: gw, mk: mk, n: n, pct: pct, needGw: GENE_GW, needMk: GENE_MK, needPct: GENE_PCT };
  }

  // ---- the box-score games. How much his badges are worth to his team next to a usual man of his overall, in OVR points: a team
  // with more of them than its overalls promise wins a little more, and the league as a whole stays where it was
  var PAR0 = 58, PAR_K = 0.000515, PAR_P = 2.7;
  function par(o) { return PAR_K * Math.pow(Math.max(0, o - PAR0), PAR_P); }
  function sum(pl) { var w = weights(pl), s = 0; for (var k in w) if (k !== 'gene') s += w[k]; return s; }
  function edge(pl) { return pl && pl.attrs ? clamp((sum(pl) - par((+pl.ovr || 64) - (pl.ib || 0))) * 0.1, -0.5, 0.5) : 0; }

  // ---- drawing: the icon on a plate in the tier's colour, as an inline SVG
  function svg(id, tier, px) {
    var b = BY_ID[id]; if (!b) return '';
    var T = tierOf(b, tier || 1), off = !tier, c = off ? '#4a4478' : T.c, p = '', rows = b.ic.split('/');
    rows.forEach(function (r, y) { for (var x = 0; x < r.length; x++) { if (r.charAt(x) !== '#') continue; var n = 1; while (r.charAt(x + n) === '#') n++; p += 'M' + (x + 4) + ' ' + (y + 4) + 'h' + n + 'v1h-' + n + 'z'; x += n; } });
    // the plate: a notched square for a badge, a diamond-cut one for the gene
    var plate = b.gene ? 'M5 0h9v1h2v1h1v1h1v2h1v9h-1v2h-1v1h-1v1h-2v1h-9v-1h-2v-1h-1v-1h-1v-2h-1v-9h1v-2h1v-1h1v-1h2z' : 'M2 0h15v1h1v1h1v15h-1v1h-1v1h-15v-1h-1v-1h-1v-15h1v-1h1z';
    return '<svg class="bd-ic" width="' + (px || 38) + '" height="' + (px || 38) + '" viewBox="0 0 19 19" shape-rendering="crispEdges" aria-hidden="true"><path d="' + plate + '" fill="' + c + '"/><path d="M2 2h15v15h-15z" fill="#14122b"/>' +
      (tier === 4 ? '<path d="M3 3h2v1h-1v1h-1zM14 3h2v2h-1v-1h-1zM3 14h1v1h1v1h-2zM15 14h1v2h-2v-1h1z" fill="' + c + '"/>' : '') + '<path d="' + p + '" fill="' + c + '"/></svg>';
  }

  var Badges = { LIST: LIST, BY_ID: BY_ID, TIERS: TIERS, GENE: GENE, GROUPS: GROUPS, of: of, natural: natural, weights: weights, list: list, next: next, score: score, raw: raw, sum: sum, par: par, edge: edge,
    tierOf: tierOf, hasGene: hasGene, geneProof: geneProof, svg: svg };
  HR.Badges = Badges;
  if (typeof module !== 'undefined' && module.exports) module.exports = Badges;
})();
