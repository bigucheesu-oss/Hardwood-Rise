// Hardwood Rivals — HR.CollegeUI (v103): the COLLEGE section. A full screen over the hub with its own pages: home, standings,
// rankings, the bracket, statistics, recruits, the transfer portal, the mock draft, schools and history, plus a page for every
// school and every player. It only reads `st.col` (through college.js and collegestory.js). ui.js lends its helpers (bind).
(function () {
  'use strict';
  const Co = window.HR.College, St = window.HR.CollegeStory, D = Co.D, X = Co._, Cm = window.HR.Compare;
  let U = null, el = null, stack = [], F = { conf: null, stat: 'pts', rec: 'top', sch: 'all', reg: 0, hist: 'champs', yr: 'all', pos: 'all' }, onShut = null;
  const PAGES = [['home', 'HOME'], ['mock', 'DRAFT BOARD'], ['players', 'PLAYERS'], ['top', 'TOP 25'], ['stand', 'STANDINGS'], ['bracket', 'BRACKET'], ['stats', 'STATS'], ['recruits', 'RECRUITS'], ['portal', 'PORTAL'], ['schools', 'SCHOOLS'], ['history', 'HISTORY']];
  const esc = s => U.esc(s), st = () => U.state(), C = () => st().col;
  const f1 = v => v == null ? '–' : (+v).toFixed(1);
  const L = u => D.LIST[u], sc = u => C().sc[u];
  const team = u => ({ id: L(u).id, abbr: L(u).abbr, name: L(u).nick, city: L(u).short, primary: L(u).primary, secondary: L(u).secondary, emblem: D.hash(L(u).id + 'em') % 8 });
  const NOBODY = { id: 'c_none', abbr: 'HS', name: '', city: '', primary: '#4a4580', secondary: '#f4f1ff', emblem: 3 };
  const logo = (u, cls) => u == null || u < 0 ? '' : U.logo(team(u), cls);
  const kit = (u, no) => U.kitOf(u == null || u < 0 ? NOBODY : team(u), no);
  const rk = u => { const r = X.rankOf(C(), u); return r <= 25 ? `<i class="cg-rk">${r}</i>` : ''; };
  const rec = u => sc(u).w + '-' + sc(u).l;
  const tierTag = u => { const t = X.tier(C(), u); return `<span class="cg-tier t${t}">${D.TIERS[t].toUpperCase()}</span>`; };
  const money = v => '$' + X.fmtK(v);
  // the star rating: five stars, halves included, and a word when there are none
  const stars = (s2, cls) => `<span class="cgs ${cls || ''}" role="img" aria-label="${esc(X.starTxt(s2))}">${s2 ? [1, 2, 3, 4, 5].map(i => `<i class="${s2 >= i * 2 ? 'f' : s2 === i * 2 - 1 ? 'h' : ''}"></i>`).join('') : '<b>UNRANKED</b>'}</span>`;
  const genTag = '<span class="cg-gen">GENERATIONAL</span>', gen = k => X.genOn(k) ? genTag : '';
  const joins = c => 'JOINS IN ' + St.year(c.s) + '-' + String(St.year(c.s) + 1).slice(2);   // this year's seniors play college ball next season
  const btn = (go, lab, cls) => `<button class="btn ${cls || ''}" data-cg="${go}">${lab}</button>`;
  const sec = (t, r) => `<div class="sec">${t}${r ? `<span class="r">${r}</span>` : ''}</div>`;
  const none = t => `<div class="card dim center">${t}</div>`;

  // one player in a list: portrait, name, stars, school, and whatever number the list is about
  function prow(k, o) {
    o = o || {}; const u = o.u != null ? o.u : k.y ? k.u : k.cm != null ? k.cm : -1, r = St.row(st(), k);
    return `<button class="cg-p" data-cg="person:${esc(k.id)}">${o.lead != null ? `<span class="cg-n">${o.lead}</span>` : ''}${U.pfImg(X.decLook(k.lk), kit(u, k.no), 'sm')}
      <span class="cg-pm"><b>${esc(X.name(k))}</b>${gen(k)}${stars(o.hs ? k.h : k.s2)}<small>${o.sub || `${logo(u, 'xs')}${esc(u >= 0 ? L(u).short : '')} · ${k.p} · ${Co.CLS_S[k.y]}`}</small></span>
      <span class="cg-pv">${o.val || (r.gp ? `<b>${f1(r.pts)}</b><small>${f1(r.reb)} R · ${f1(r.ast)} A</small>` : '')}</span></button>`;
  }
  function newsItem(n) {
    const i = n.t.indexOf(': '), k = i > 0 && i < 22 ? n.t.slice(0, i) : '', t = k ? n.t.slice(i + 2) : n.t, go = n.id ? 'person:' + n.id : n.u != null ? 'school:' + n.u : '';
    return `<button class="cg-news k-${esc(n.k)}" ${go ? `data-cg="${esc(go)}"` : 'disabled'}>${n.u != null ? logo(n.u, 'sm') : '<span class="cg-nb"></span>'}<span>${k ? `<b>${esc(k)}</b>` : ''}${esc(t)}</span></button>`;
  }
  // v107: Athleticism, IQ and Build. R = Tools.rows(player); num: show the number too (never for a college player)
  const TG = { A: '#5ee08a', B: '#ffd23f', C: '#ff9f43', D: '#ff6b5e', F: '#ff6b5e' }, SHORT3 = { ath: 'ATH', iq: 'IQ', build: 'BUILD' };
  const RUN = { layup: 'Layup', dunk: 'Dunk', inside: 'Inside', mid: 'Mid-Range', three: 'Three', ft: 'Free Throw', dribble: 'Dribbling', pass: 'Passing', reb: 'Rebound', perD: 'Perimeter D', intD: 'Interior D', steal: 'Steal', block: 'Block' };
  const toolsHTML = (R, num) => `<div class="tl3">${R.map(r => `<div class="tl-r" style="--c:${TG[r.grade[0]]}"><span class="tl-g"><b>${r.grade}</b>${num ? `<i>${r.v}</i>` : ''}</span><div><h5>${r.label}<em>${r.word.toUpperCase()}</em></h5><p>${r.means}</p><small>${r.runs.map(k => RUN[k]).join(' · ')}</small></div></div>`).join('')}</div>`;
  const chips3 = k => `<span class="tl-c">${X.TL.rows(X.asP(k)).map(r => `<i style="--c:${TG[r.grade[0]]}">${SHORT3[r.k]} <b>${r.grade}</b></i>`).join('')}</span>`;
  const newsList = (a, n) => a.length ? `<div class="card cg-nl">${a.slice(0, n).map(newsItem).join('')}</div>` : none('No headlines yet. The season is about to tip off.');

  // ------------------------------------------------------------------ v145: who he plays like
  const HAB = { share: 'Passes first', iso: 'Isolation', shoot3: 'Threes', shootMid: 'Mid-range', pullup: 'Pull-ups', contested: 'Tough shots', fade: 'Fadeaways', drive: 'Drives', finish: 'Finishes over help', dunk: 'Dunks', poster: 'Posters', euro: 'Euro steps', chain: 'Dribble moves', stepback: 'Step-backs', spin: 'Spin moves', post: 'Post-ups', cut: 'Cuts', crash: 'Offensive glass', push: 'Fast breaks', steal: 'Goes for steals', block: 'Goes for blocks', help: 'Help defense' };
  const MODE = { col: 'IN COLLEGE', hs: 'OUT OF HIGH SCHOOL' };
  const cmWho = e => e.id === 'me' ? 'You' : e.hof ? 'Hall of Famer' : e.leg && !st().league.teams.some(t => t.roster.some(p => p.id === e.id)) ? 'Retired great' : (e.team ? esc(e.team.city + ' ' + e.team.name) : 'Free agent') + (e.leg ? ' · Franchise legend' : e.mvp ? ` · ${e.mvp}× MVP` : e.as ? ` · ${e.as}× All-Star` : '');
  const cmPf = (e, cls) => U.pfImg(e.look, e.team ? U.kitOf(e.team, e.no) : kit(-1, e.no), cls);
  // the comparison to show: out of high school it was settled the day he enrolled, as long as that pro's numbers are on file
  function compOf(k, m) { const cp = m === 'hs' && k.y ? k.cp : null; return cp ? Cm.against(st(), k, m, cp[0]) || { gone: cp } : Cm.best(st(), k, m, 1)[0] || null; }
  function compCard(k, m, lab) {
    const x = compOf(k, m); if (!x) return '';
    if (x.gone) return `<button class="cg-cmp" data-cg="pro:${esc(x.gone[0])}"><span class="cg-pm"><small class="l">${lab}</small><b>${esc(x.gone[1])}</b></span><span class="cg-pv"><b>${x.gone[2]}%</b><small>MATCH</small></span></button>`;
    return `<button class="cg-cmp" data-cg="comp:${esc(k.id)}~${m}~${esc(x.e.id)}">${cmPf(x.e, 'big')}<span class="cg-pm"><small class="l">${lab}</small><b>${esc(x.e.name)}</b><small>${x.e.pos} · ${cmWho(x.e)}</small>${x.say.length ? `<em>${esc('Both ' + x.say.slice(0, 2).join(' and '))}</em>` : ''}</span><span class="cg-pv"><b>${x.pct}%</b><small>MATCH</small></span></button>`;
  }
  function compSec(Q) {   // on a player's page: today's comparison, then the one he came out of high school with
    const k = Q.k, col = Q.col;
    if (k) { const a = k.y && Cm.mode(k) === 'col' ? compCard(k, 'col', MODE.col) : '', b = compCard(k, 'hs', MODE.hs); return a || b ? sec('PLAYS LIKE', 'TAP TO COMPARE') + `<div class="card flush cg-cms">${a}${b}</div>` : ''; }
    const o = col ? [['cc', MODE.col], ['cp', MODE.hs]].filter(x => col[x[0]]) : [];
    return o.length ? sec('SCOUTS COMPARED HIM TO') + `<div class="card flush cg-cms">${o.map(x => `<button class="cg-cmp" data-cg="pro:${esc(col[x[0]][0])}"><span class="cg-pm"><small class="l">${x[1]}</small><b>${esc(col[x[0]][1])}</b></span><span class="cg-pv"><b>${col[x[0]][2]}%</b><small>MATCH</small></span></button>`).join('')}</div>` : '';
  }
  // v165: "X with a jetpack": the same player as somebody famous, with one thing better. One out of high school and one in college, if any fits
  function twistRows(Q) {
    const T = Q.k ? Q.k.tw : Q.col && Q.col.tw; if (!T) return '';
    const row = i => { const t = T[i]; if (!t) return ''; const go = Q.k && Cm.against(st(), Q.k, i ? 'col' : 'hs', t[0]) ? `comp:${esc(Q.k.id)}~${i ? 'col' : 'hs'}~${esc(t[0])}` : 'pro:' + esc(t[0]); return `<button data-cg="${go}"><small>${i ? 'IN COLLEGE' : 'OUT OF HIGH SCHOOL'}</small><q>${esc(t[2])}</q></button>`; };
    const h = row(1) + row(0); return h ? `<div class="cg-tw">${h}</div>` : '';
  }
  // v162: the player he grew up watching, and what that did to his choice of school
  function favSec(Q) {
    const f = Co.favOf(st(), Q.k || Q.col); if (!f) return '';
    const s = f.u >= 0 ? L(f.u).short : '', first = Q.k && !Q.k.y ? Q.k.cm : ((Q.col && Q.col.ev || []).filter(e => e[1] === 'C')[0] || [])[2], open = Q.k && !Q.k.y && Q.k.cm == null;
    const say = !s ? 'Never played in college.' : first === f.u ? `He followed him to ${s}.` : open ? (Q.k.of || []).some(o => o[0] === f.u) ? `Went to ${s}, which gives them an edge.` : `Went to ${s}, who have not offered him yet.` : `Went to ${s}.`;
    return sec('FAVORITE PLAYER', f.goat ? 'HIS GOAT' : 'PLAYS LIKE HIM') + `<div class="card flush cg-list"><button class="cg-p cg-fav" ${f.me ? 'data-cg="me"' : `data-cg="person:${esc(f.id)}"`}>${f.look ? U.pfImg(f.look, f.team ? U.kitOf(f.team, f.no) : kit(f.u, f.no), 'sm') : '<span class="pf sm"></span>'}<span class="cg-pm"><b>${esc(f.name)}</b><small>${f.me ? 'You' : f.hof ? 'Hall of Famer' : f.out ? 'Retired great' : f.pos}${f.team ? ' · ' + esc(f.team.name) : ''}</small><em>${esc(say)}</em></span><span class="cg-pv">${f.u >= 0 ? logo(f.u, 'sm') : ''}</span></button></div>`;
  }
  // the two of them side by side
  function comp(a) {
    const [id, m, pid] = a.split('~'), k = X.index(C())[id], x = k && (pid && Cm.against(st(), k, m, pid) || Cm.best(st(), k, m, 1)[0]); if (!x) return none('No comparison on file any more.');
    const e = x.e, u = k.y ? k.u : k.cm != null ? k.cm : -1, lk = X.decLook(k.lk), l = x.line, pl = e.line, more = Cm.best(st(), k, m, 5).filter(q => q.e.id !== e.id).slice(0, 4), word = v => v >= 0.85 ? 'Very close' : v >= 0.7 ? 'Close' : v >= 0.5 ? 'Somewhat' : 'Different', bar = (t, v) => `<div class="cg-bar"><small>${t}</small><i><u style="width:${Math.round(v * 100)}%"></u></i><b>${word(v)}</b></div>`;
    const row = (t, p, q) => `<tr><td class="n">${p}</td><td class="m">${t}</td><td class="n">${q}</td></tr>`, when = m === 'hs' ? 'SENIOR YEAR' : l.last ? 'LAST SEASON' : 'THIS SEASON', his = e.src === 'best' ? 'BEST SEASONS' : e.src === 'now' ? 'THIS SEASON' : 'EXPECTED';
    return `<div class="card cg-vs"><button data-cg="person:${esc(k.id)}">${U.pfImg(lk, kit(u, k.no), 'big')}<b>${esc(X.name(k))}</b><small>${k.y ? esc(L(k.u).short) + ' · ' + Co.CLS_S[k.y] : 'High school senior'}</small></button><div><b>${x.pct}%</b><small>MATCH</small><em>${MODE[m]}</em></div><button data-cg="pro:${esc(e.id)}">${cmPf(e, 'big')}<b>${esc(e.name)}</b><small>${cmWho(e)}</small></button></div>
      ${sec('WHY')}<div class="card cg-ds"><ul>${x.why.map(t => `<li class="p">${esc(t)}</li>`).join('')}${x.diff ? `<li class="m">${esc(x.diff)}</li>` : ''}</ul></div>
      <div class="card cg-cl">${bar('NUMBERS', x.num)}${bar('PLAY STYLE', x.sty)}${bar('SIZE', x.size)}</div>
      ${sec('NUMBERS AND SIZE')}<div class="card flush"><table class="tbl cg-tbl cg-vt"><thead><tr><th>${when}</th><th></th><th>${his}</th></tr></thead><tbody>${[['PTS', 'pts'], ['REB', 'reb'], ['AST', 'ast'], ['STL', 'stl'], ['BLK', 'blk']].map(q => row(q[0], f1(l[q[1]]), f1(pl[q[1]]))).join('')}${row('POSITION', k.p, e.pos)}${row('HEIGHT', U.ht(lk.heightIn), U.ht(e.look.heightIn))}${row('WEIGHT', lk.weightLb, e.look.weightLb)}${e.look.wingspanIn ? row('WINGSPAN', U.ht(lk.wingspanIn), U.ht(e.look.wingspanIn)) : ''}</tbody></table></div>
      ${sec('PLAY STYLE', 'NEXT TO THEIR OWN LEVEL')}<div class="card cg-hb"><p><i class="a"></i>${esc(X.name(k))}<i class="b"></i>${esc(e.name)}</p>${x.bars.map(b => `<div><small>${HAB[b.k]}</small><span><i class="b" style="left:${b.b}%"></i><i class="a" style="left:${b.a}%"></i></span></div>`).join('')}<p class="dim sm">Left is less than usual, right is more. The middle is an average player at their level.</p></div>
      ${more.length ? sec('ALSO PLAYS LIKE') + `<div class="card flush cg-list">${more.map(q => `<button class="cg-p" data-cg="comp:${esc(k.id)}~${m}~${esc(q.e.id)}">${cmPf(q.e, 'sm')}<span class="cg-pm"><b>${esc(q.e.name)}</b><small>${q.e.pos} · ${cmWho(q.e)}</small></span><span class="cg-pv"><b>${q.pct}%</b></span></button>`).join('')}</div>` : ''}
      ${btn('pro:' + esc(e.id), 'OPEN ' + esc(e.name.toUpperCase()), 'wide teal')}<p class="dim sm center">A comparison goes by numbers, play style, size and position. It says how he plays, not how good he will be.</p>`;
  }

  // ------------------------------------------------------------------ pages
  const P = {};
  P.home = () => {
    const c = C(), T = c.tr, me = !st().commish && st().player.draft && st().player.draft.school, mu = me && D.BY_NAME[me] ? D.BY_NAME[me].i : null;
    let hero;
    if (T && T.ch != null) hero = `<button class="card cg-hero" data-cg="school:${T.ch}" style="--tc:${L(T.ch).primary}">${logo(T.ch, 'xl')}<span><small>${St.year(c.s)} NATIONAL CHAMPIONS</small><b>${esc(L(T.ch).name)}</b><em>${T.sc[0]}-${T.sc[1]} over ${esc(L(T.ru).short)} · ${rec(T.ch)}</em></span></button>`;
    else { const u = X.ranks(c)[0], n = X.topMan(c, u); hero = `<button class="card cg-hero" data-cg="school:${u}" style="--tc:${L(u).primary}">${logo(u, 'xl')}<span><small>NO. 1 IN THE COUNTRY</small><b>${esc(L(u).name)}</b><em>${rec(u)}${n && n.S[0] ? ` · led by ${esc(X.name(n))}` : ''}</em></span></button>`; }
    const alma = mu == null ? '' : `${sec('YOUR SCHOOL')}<button class="card cg-alma" data-cg="school:${mu}" style="--tc:${L(mu).primary}">${logo(mu, 'lg')}<span><b>${esc(L(mu).name)}</b><small>${rec(mu)}${X.rankOf(c, mu) <= 25 ? ' · No. ' + X.rankOf(c, mu) + ' in the country' : ''} · ${esc(D.CONFS[sc(mu).c].name)}</small></span></button>`;
    const race = St.race(st(), 5), aw = c.awd;
    const poy = aw ? awardCard(aw, c.s) : race.length ? sec('PLAYER OF THE YEAR RACE') + `<div class="card flush cg-list">${race.map((r, i) => prow(r.k, { lead: i + 1 })).join('')}</div>` : '';
    const top = c.hs.slice(0, 3), M = St.mock(st(), U.pickOrder ? U.pickOrder() : null), G = c.pl.concat(c.hs).filter(X.genOn)[0];
    // the players in college now come first; next year's recruits wait at the bottom
    const face = G ? `<button class="card cg-hero cg-face" data-cg="person:${esc(G.id)}" style="--tc:#8a6a12">${U.pfImg(X.decLook(G.lk), kit(G.y ? G.u : G.cm != null ? G.cm : -1, G.no), 'big')}<span><small>GENERATIONAL PROSPECT</small><b>${esc(X.name(G))}</b><em>${G.y ? `${Co.CLS[G.y]}, ${esc(L(G.u).short)}` : G.cm != null ? 'High school senior, going to ' + esc(L(G.cm).short) : 'High school senior, still choosing a school'}. The projected face of the league.</em></span></button>` : '';
    const board = M.length && !(st().fo && st().fo.lastDraft && st().fo.lastDraft.s === c.s && c.ph !== 'season') ? sec('TOP DRAFT PROSPECTS', 'IN COLLEGE NOW') + `<div class="card flush cg-list">${M.slice(0, 10).map(m => prow(m.k, { lead: m.pick })).join('')}</div>` + btn('go:mock', 'FULL DRAFT BOARD', 'wide gold') : '';
    const names = c.pl.slice().sort((a, b) => b.r - a.r).slice(0, 5);
    return face + hero + alma + board + (poy || sec('BIGGEST NAMES IN COLLEGE') + `<div class="card flush cg-list">${names.map(k => prow(k)).join('')}</div>`) + btn('go:players', 'ALL COLLEGE PLAYERS', 'wide') + sec('HEADLINES') + newsList(c.news, 12)
      + (top.length ? sec('NEXT YEAR\'S RECRUITS', joins(c)) + `<div class="card flush cg-list">${top.map(k => recruitRow(k)).join('')}</div>` + btn('go:recruits', 'NEXT YEAR\'S RECRUITS', 'wide') : '');
  };
  function awardCard(aw, s) {
    const one = (k, r) => r ? `<button class="cg-aw" data-cg="person:${esc(r[0])}"><small>${esc(Co.AWARD[k])}</small><b>${esc(r[1])}</b><em>${logo(r[2], 'xs')}${esc(L(r[2]).short)}${r[3] ? ' · ' + Co.CLS_S[r[3]] : ''}</em></button>` : '';
    const five = (k, a) => a && a.length ? `<div class="cg-aa"><small>${k === 'AA1' ? 'FIRST TEAM ALL-AMERICAN' : 'SECOND TEAM ALL-AMERICAN'}</small>${a.map(r => `<button data-cg="person:${esc(r[0])}">${logo(r[2], 'xs')}<b>${esc(r[1])}</b><em>${esc(L(r[2]).abbr)}</em></button>`).join('')}</div>` : '';
    return sec(St.year(s) + ' AWARDS') + `<div class="card cg-aws">${['POY', 'FOY', 'DPOY', 'TMVP'].map(k => one(k, aw[k])).join('')}${five('AA1', aw.AA1)}${five('AA2', aw.AA2)}</div>`;
  }
  P.top = () => {
    const c = C(), o = X.ranks(c).slice(0, 25), pre = {}; (c.pre || []).forEach((u, i) => { pre[u] = i + 1; });
    return sec('NATIONAL RANKINGS', St.status(c)) + `<div class="card flush"><table class="tbl stand cg-tbl"><thead><tr><th>#</th><th class="l">SCHOOL</th><th>W-L</th><th>PRE</th></tr></thead><tbody>${o.map((u, i) => `<tr data-cg="school:${u}"><td class="n">${i + 1}</td><td class="l tm">${logo(u, 'sm')}<b>${esc(L(u).short)}</b><small>${esc(D.CONFS[sc(u).c].short)}</small></td><td class="n">${rec(u)}</td><td>${pre[u] ? '#' + pre[u] : 'NR'}</td></tr>`).join('')}</tbody></table></div>
      <p class="dim sm center">Rankings weigh results, margins and the strength of every opponent. PRE is where the season started.</p>`;
  };
  P.stand = () => {
    const c = C(), my = F.conf, conf = i => `${sec(D.CONFS[i].name.toUpperCase(), D.TIERS[D.CONFS[i].tier].toUpperCase())}<div class="card flush"><table class="tbl stand cg-tbl"><thead><tr><th>#</th><th class="l">SCHOOL</th><th>CONF</th><th>ALL</th></tr></thead><tbody>${X.standings(c, i).map((r, n) => `<tr data-cg="school:${r.u}"><td class="n">${n + 1}</td><td class="l tm">${logo(r.u, 'sm')}<b>${esc(L(r.u).short)}</b>${rk(r.u)}</td><td class="n">${r.cw}-${r.cl}</td><td>${r.w}-${r.l}</td></tr>`).join('')}</tbody></table></div>`;
    return chips('conf', [[null, 'ALL']].concat(D.CONFS.map((q, i) => [i, q.short])), my) + (my == null ? D.CONFS.map((q, i) => conf(i)).join('') : conf(my)) + `<p class="dim sm center">Games are ${Co.GAME_MIN} minutes, two ${Co.GAME_MIN / 2}-minute halves. Everybody plays 14 conference games and 16 others. The conference tournament winner goes to the national tournament.</p>`;
  };
  const chips = (key, a, cur) => `<div class="cg-chips">${a.map(x => `<button class="${x[0] === cur ? 'on' : ''}" data-cg="set:${key}:${x[0] == null ? '' : x[0]}">${esc(x[1])}</button>`).join('')}</div>`;
  P.bracket = () => {
    const c = C(), T = c.tr;
    if (!T) {   // who would get in today
      const auto = D.CONFS.map((q, i) => c.ct && c.ct[i].w != null ? c.ct[i].w : X.standings(c, i)[0].u), P2 = X.pow(c), v = u => P2[u] + sc(u).w * 0.35 - sc(u).l * 0.35;
      const rest = D.LIST.map(s => s.i).filter(u => auto.indexOf(u) < 0).sort((a, b) => v(b) - v(a)), f = auto.concat(rest.slice(0, 24)).sort((a, b) => v(b) - v(a));
      return sec('IF THE TOURNAMENT STARTED TODAY', '32 TEAMS') + `<div class="card flush cg-proj">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<div><i>${i + 1}</i>${f.slice(i * 4, i * 4 + 4).map(u => `<button data-cg="school:${u}">${logo(u, 'sm')}<b>${esc(L(u).abbr)}</b></button>`).join('')}</div>`).join('')}</div>
        ${sec('FIRST TEAMS OUT')}<div class="card flush cg-proj out"><div><i></i>${rest.slice(24, 28).map(u => `<button data-cg="school:${u}">${logo(u, 'sm')}<b>${esc(L(u).abbr)}</b></button>`).join('')}</div></div>
        ${c.ct ? sec('CONFERENCE TOURNAMENTS') + c.ct.map((q, i) => `<div class="card cg-ct"><small>${esc(D.CONFS[i].short)}</small>${q.w != null ? `<button data-cg="school:${q.w}">${logo(q.w, 'sm')}<b>${esc(L(q.w).name)}</b><em>CHAMPIONS</em></button>` : `<span class="dim">${q.a.map(u => esc(L(u).abbr)).join(' · ')} still alive</span>`}</div>`).join('') : ''}
        <p class="dim sm center">Eight conference champions and the 24 best teams left make the field.</p>`;
    }
    const side = (u, s, w) => u == null ? '<span class="bk-t tbd"><i></i><b>TBD</b><em></em></span>' : `<button class="bk-t ${w === 1 ? 'won' : w === 0 ? 'lost' : ''}" data-cg="school:${u}"><i>${T.sd[u]}</i>${logo(u, 'xs')}<b>${esc(L(u).abbr)}</b><em>${s == null ? '' : s}</em></button>`;
    const gm = (r, n, pre) => { const g = T.r[r]; if (g && g[n * 4] != null) { const a = g.slice(n * 4, n * 4 + 4), w = a[2] > a[3]; return `<div class="bk-m done">${side(a[0], a[2], w ? 1 : 0)}${side(a[1], a[3], w ? 0 : 1)}</div>`; } return `<div class="bk-m ${pre ? '' : 'tbd'}">${side(pre ? pre[0] : null)}${side(pre ? pre[1] : null)}</div>`; };
    const next = (r, n) => T.a && T.r.length === r ? [T.a[n * 2], T.a[n * 2 + 1]] : null;
    const region = i => { const t = T.reg[i], o = [0, 7, 3, 4, 2, 5, 1, 6], r0 = [0, 1, 2, 3].map(n => gm(0, i * 4 + n, [t[o[n * 2]], t[o[n * 2 + 1]]])); return `<div class="bk-conf"><div class="bk-cn">${Co.REGIONS[i].toUpperCase()} REGION</div><div class="bk-cols"><div class="bk-h">ROUND OF 32</div><div class="bk-h">ROUND OF 16</div><div class="bk-h">QUARTERFINAL</div><div class="bk-col">${r0.join('')}</div><div class="bk-col">${[0, 1].map(n => gm(1, i * 2 + n, next(1, i * 2 + n))).join('')}</div><div class="bk-col">${gm(2, i, next(2, i))}</div></div></div>`; };
    const mvp = T.mvp && X.index(c)[T.mvp];
    return (T.ch != null ? `<div class="bk-champ" style="--tc:${L(T.ch).primary}">${logo(T.ch, 'lg')}<span><small>${St.year(c.s)} NATIONAL CHAMPIONS</small><b>${esc(L(T.ch).name)}</b></span></div>` : '') +
      `<div class="card bracket"><div class="bk-conf bk-fin"><div class="bk-cn">FINAL FOUR</div><div class="cg-ff">${gm(3, 0, next(3, 0))}${gm(3, 1, next(3, 1))}</div><div class="bk-h">CHAMPIONSHIP</div>${gm(4, 0, next(4, 0))}</div>${[0, 1, 2, 3].map(region).join('')}</div>${mvp ? sec('TOURNAMENT MVP') + `<div class="card flush cg-list">${prow(mvp)}</div>` : ''}`;
  };
  const STATS = [['pts', 'POINTS'], ['reb', 'REBOUNDS'], ['ast', 'ASSISTS'], ['stl', 'STEALS'], ['blk', 'BLOCKS'], ['fg', 'FG%'], ['tp', '3P%']];
  P.stats = () => {
    const a = St.leaders(st(), F.stat, 25), lab = STATS.filter(x => x[0] === F.stat)[0][1];
    return chips('stat', STATS, F.stat) + sec('NATIONAL LEADERS · ' + lab, Co.GAME_MIN + '-MIN GAMES') + (a.length ? `<div class="card flush cg-list">${a.map((r, i) => prow(r.k, { lead: i + 1, val: `<b>${f1(r[F.stat])}</b><small>${r.gp} GP</small>` })).join('')}</div>` : none('No games played yet.'));
  };
  function recruitRow(k) {
    const lean = k.cm == null ? St.leaning(st(), k) : null, hs = D.HIGH[k.hs];
    return prow(k, { hs: 1, lead: k.hr, u: k.cm != null ? k.cm : -1, sub: `${k.p} · ${U.ht(X.ht(k))} · ${esc(hs[1])}, ${D.STATES[hs[2]][0]}`,
      val: k.cm != null ? `${logo(k.cm, 'sm')}<small class="in">COMMITTED</small>` : lean.length ? `<span class="cg-lean">${lean.slice(0, 3).map(x => logo(x.u, 'xs')).join('')}</span><small>${lean[0].pct}% ${esc(L(lean[0].u).abbr)}</small>` : '<small>OPEN</small>' });
  }
  P.recruits = () => {
    const c = C(), next = St.year(c.s) , tabs = chips('rec', [['top', 'TOP 100'], ['open', 'UNDECIDED'], ['done', 'COMMITTED'], ['class', 'CLASS RANKINGS']], F.rec);
    if (F.rec === 'class') {
      const R = c.cr ? c.cr.map(x => ({ u: x[0], v: x[1], n: x[2], five: x[3], four: x[4], tr: x[5], top: x[6] })) : X.classRanks(c).filter(x => x.n).slice(0, 25).map(x => ({ u: x.u, v: Math.round(x.v), n: x.n, five: x.five, four: x.four, tr: x.tr, top: x.top }));
      return tabs + sec(next + ' RECRUITING CLASSES') + (R.length ? `<div class="card flush"><table class="tbl stand cg-tbl"><thead><tr><th>#</th><th class="l">SCHOOL</th><th><i class="cg-s1">5</i></th><th><i class="cg-s1">4</i></th><th>ALL</th><th>PTS</th></tr></thead><tbody>${R.map((x, i) => `<tr data-cg="school:${x.u}"><td class="n">${i + 1}</td><td class="l tm">${logo(x.u, 'sm')}<b>${esc(L(x.u).short)}</b></td><td class="n">${x.five || '–'}</td><td>${x.four || '–'}</td><td>${x.n + (x.tr || 0)}</td><td class="n">${x.v}</td></tr>`).join('')}</tbody></table></div><p class="dim sm center">ALL counts recruits and transfers. 4 stars includes four and a half.</p>` : none('Nobody has committed yet.'));
    }
    let a = c.hs; if (F.rec === 'open') a = a.filter(k => k.cm == null); if (F.rec === 'done') a = a.filter(k => k.cm != null);
    return tabs + sec('CLASS OF ' + next, joins(c)) + (F.rec === 'top' ? '<p class="dim sm">High school seniors. They choose a college during this season and start playing next season.</p>' : '') + (a.length ? `<div class="card flush cg-list">${a.slice(0, 100).map(recruitRow).join('')}</div>` : none(c.ph === 'summer' ? 'This class has signed. The next one arrives with the new season.' : 'Nobody here yet.'));
  };
  P.portal = () => {
    const c = C(), ix = X.index(c), a = (c.por || []).map(p => ({ p, k: ix[p.id] })).filter(x => x.k).sort((x, y) => y.p.s2 - x.p.s2 || y.k.r - x.k.r);
    const row = x => `<button class="cg-p" data-cg="person:${esc(x.k.id)}">${U.pfImg(X.decLook(x.k.lk), kit(x.p.to != null ? x.p.to : x.p.fr, x.k.no), 'sm')}<span class="cg-pm"><b>${esc(X.name(x.k))}</b>${stars(x.p.s2)}<small>${x.k.p} · ${Co.CLS_S[x.k.y]} · wants ${esc(Co.WHY_TR[x.p.why])}</small></span><span class="cg-pv mv">${logo(x.p.fr, 'sm')}<i></i>${x.p.to != null ? logo(x.p.to, 'sm') : '<b class="q">?</b>'}</span></button>`;
    return (a.length ? sec(St.year(c.s) + ' TRANSFER PORTAL', a.length + ' PLAYERS') + `<div class="card flush cg-list">${a.slice(0, 80).map(row).join('')}</div>` : none('The portal opens when the national tournament ends. Players look for minutes, money, a bigger stage or a way home.')) + (c.ph === 'closed' ? '<p class="dim sm center">They choose their new schools after the pro draft.</p>' : '');
  };
  P.mock = () => {
    const c = C(), LD = st().fo && st().fo.lastDraft;
    if (LD && LD.s === c.s && c.ph !== 'season' && LD.picks.length) {   // the draft itself, once it has happened
      const pk = d => { const t = U.teamById(d.tid), q = U.find(d.pid); return `<button class="cg-p" data-cg="person:${esc(d.pid)}"><span class="cg-n">${d.pick}</span>${t ? U.logo(t, 'sm') : ''}${q ? U.pfImg(q.look, U.kitOf(t, q.number), 'sm') : ''}<span class="cg-pm"><b>${esc(d.name)}</b>${d.gen ? genTag : ''}${d.s2 != null ? stars(d.s2) : ''}<small>${d.u != null ? logo(d.u, 'xs') : ''}${esc(d.from || (d.u === null ? 'International' : ''))}${d.from || d.u === null ? ' · ' : ''}${esc(d.pos)}</small></span><span class="cg-pv"><b>${t ? esc(t.abbr) : ''}</b></span></button>`; };
      return sec(St.year(c.s) + ' DRAFT', 'RESULTS') + `<div class="card flush cg-list">${LD.picks.map(pk).join('')}</div>`;
    }
    const M = St.mock(st(), U.pickOrder ? U.pickOrder() : null), dec = {}; (c.dec || []).forEach(d => { dec[d[0]] = d; });
    const n0 = c.w < 3 && c.ph === 'season', back = (c.dec || []).filter(d => !d[1] && d[2] <= 40).map(d => ({ d, k: X.index(c)[d[0]] })).filter(x => x.k).sort((a, b) => a.d[2] - b.d[2]).slice(0, 10);
    const row = m => { const r = St.draftReport(st(), m.k); return `<button class="cg-p cg-mk" data-cg="person:${esc(m.id)}"><span class="cg-n">${m.pick}</span>${m.team ? U.logo(m.team, 'sm') : ''}${U.pfImg(X.decLook(m.k.lk), kit(m.k.u, m.k.no), 'sm')}<span class="cg-pm"><b>${esc(X.name(m.k))}</b>${gen(m.k)}${stars(m.k.s2)}<small>${logo(m.k.u, 'xs')}${esc(L(m.k.u).short)} · ${m.k.p} · ${Co.CLS_S[m.k.y]} · ${U.ht(X.ht(m.k))}</small>${chips3(m.k)}${like(m.k)}${m.pick <= 14 ? `<em>${esc(r.role)}</em>` : ''}</span><span class="cg-pv">${m.row.gp ? `<b>${f1(m.row.pts)}</b><small>PPG</small>` : ''}${m.mv == null ? '<small class="in">NEW</small>' : m.mv ? `<small class="${m.mv > 0 ? 'up' : 'dn'}">${m.mv > 0 ? '▲' : '▼'}${Math.abs(m.mv)}</small>` : ''}</span></button>`; };
    const like = k => { const x = Cm.best(st(), k, null, 1)[0]; return x ? `<small class="cg-lk">Plays like <b>${esc(x.e.name)}</b></small>` : ''; };
    if (!M.length) return none('The draft is over. The next board goes up when the new season tips off.');
    return sec(St.year(c.s) + ' DRAFT BOARD', c.ph === 'closed' ? 'FINAL' : n0 ? 'PRESEASON' : 'IF IT WERE TODAY') + `<div class="card flush cg-list">${M.slice(0, 30).map(row).join('')}</div>` + (M.length > 30 ? sec('SECOND ROUND') + `<div class="card flush cg-list">${M.slice(30).map(row).join('')}</div>` : '')
      + (back.length ? sec('GOING BACK TO SCHOOL') + `<div class="card flush cg-list">${back.map(x => prow(x.k, { val: `<b>#${x.d[2]}</b><small>PROJECTED</small>` })).join('')}</div>` : '') + '<p class="dim sm center">This is what scouts think. They have been wrong before. The board moves all season. Tap a player for his profile.</p>';
  };
  P.players = () => {   // everybody in college now, best reputation first
    const c = C(), a = c.pl.filter(k => (F.yr === 'all' || k.y === +F.yr) && (F.pos === 'all' || k.p === F.pos)).sort((x, y) => y.r - x.r || y.S[15] - x.S[15]), pick = {}; (c.mock || []).forEach((id, i) => { pick[id] = i + 1; });
    return chips('yr', [['all', 'ALL YEARS'], ['1', 'FRESHMEN'], ['2', 'SOPHOMORES'], ['3', 'JUNIORS'], ['4', 'SENIORS']], F.yr) + chips('pos', [['all', 'ALL'], ['PG', 'PG'], ['SG', 'SG'], ['SF', 'SF'], ['PF', 'PF'], ['C', 'C']], F.pos)
      + sec('PLAYERS IN COLLEGE NOW', a.length > 100 ? 'TOP 100 OF ' + a.length : a.length + ' PLAYERS') + `<div class="card flush cg-list">${a.slice(0, 100).map((k, i) => prow(k, { lead: i + 1, sub: `${logo(k.u, 'xs')}${esc(L(k.u).short)} · ${k.p} · ${Co.CLS_S[k.y]}${pick[k.id] ? ` <i class="cg-pj">DRAFT #${pick[k.id]}</i>` : ''}` })).join('')}</div>`;
  };
  P.schools = () => {
    const c = C(), a = D.LIST.map(s => s.i).filter(u => F.sch === 'all' || X.tier(c, u) === +F.sch).sort((x, y) => sc(y).pr - sc(x).pr);
    return chips('sch', [['all', 'ALL 64'], ['2', 'HIGH-MAJOR'], ['1', 'MID-MAJOR'], ['0', 'LOW-MAJOR']], F.sch) + `<div class="cg-grid">${a.map(u => `<button class="cg-sch" data-cg="school:${u}" style="--tc:${L(u).primary}">${logo(u, 'lg')}<b>${esc(L(u).short)}</b><small>${esc(L(u).nick)}</small><em>${rec(u)}</em></button>`).join('')}</div>`;
  };
  const who = r => r ? `<button data-cg="person:${esc(r[2])}">${esc(r[1])}</button>` : '';
  P.history = () => {
    const c = C(), tabs = chips('hist', [['champs', 'CHAMPIONS'], ['awards', 'AWARDS'], ['records', 'RECORDS'], ['titles', 'MOST TITLES'], ['legends', 'LEGENDS']], F.hist), H = c.hist.slice().reverse();
    if (F.hist === 'champs') return tabs + `<div class="card flush"><table class="tbl stand cg-tbl"><thead><tr><th>YEAR</th><th class="l">CHAMPION</th><th>FINAL</th></tr></thead><tbody>${H.map(h => `<tr data-cg="school:${h.ch}"><td class="n">${St.year(h.s)}</td><td class="l tm">${logo(h.ch, 'sm')}<b>${esc(L(h.ch).short)}</b></td><td>${h.sc[0]}-${h.sc[1]} ${esc(L(h.ru).abbr)}</td></tr>`).join('')}</tbody></table></div>`;
    if (F.hist === 'awards') return tabs + H.slice(0, 25).map(h => awardCard(h.aw, h.s)).join('');
    if (F.hist === 'titles') return tabs + `<div class="card flush"><table class="tbl stand cg-tbl"><thead><tr><th>#</th><th class="l">SCHOOL</th><th>TITLES</th><th>LAST</th></tr></thead><tbody>${D.LIST.map(s => s.i).filter(u => X.titles(c, u)).sort((a, b) => X.titles(c, b) - X.titles(c, a) || sc(b).pr - sc(a).pr).map((u, i) => { const t = St.oldTitles(u).concat(sc(u).ti.map(St.year)); return `<tr data-cg="school:${u}"><td class="n">${i + 1}</td><td class="l tm">${logo(u, 'sm')}<b>${esc(L(u).short)}</b></td><td class="n g">${t.length}</td><td>${t[t.length - 1]}</td></tr>`; }).join('')}</tbody></table></div>`;
    if (F.hist === 'legends') {
      const a = legends(); return tabs + (a.length ? `<div class="card flush cg-list">${a.map((x, i) => `<button class="cg-p" data-cg="person:${esc(x.id)}"><span class="cg-n">${i + 1}</span>${logo(x.u, 'sm')}<span class="cg-pm"><b>${esc(x.name)}</b><small>${esc(x.res)}</small></span></button>`).join('')}</div>` : none('Legends take a few seasons.'));
    }
    return tabs + sec('NATIONAL RECORDS') + recTable(c.rec, true);
  };
  function recTable(R, nat) {
    const row = (lab, v, r) => r ? `<div class="cg-rec"><small>${lab}</small><b>${v}</b><span>${who(r)}${nat && r[4] != null ? ' · ' + esc(L(r[4]).short) : ''} · ${St.year(r[3])}</span></div>` : '';
    return `<div class="card cg-recs">${row('POINTS IN A GAME', R.g && R.g[0], R.g)}${Co.REC.map(x => row(x[1].toUpperCase(), R[x[0]] && R[x[0]][0], R[x[0]])).join('')}${row('CAREER POINTS', R.cp && R.cp[0], R.cp)}${R.w ? `<div class="cg-rec"><small>WINS IN A SEASON</small><b>${R.w[0]}-${R.w[1]}</b><span>${nat && R.w[3] != null ? esc(L(R.w[3]).short) + ' · ' : ''}${St.year(R.w[2])}</span></div>` : ''}</div>`;
  }
  // the greatest college careers: everybody whose honours are on file, wherever they went after
  function legends() {
    const c = C(), W = { POY: 6, AA1: 3, AA2: 1.5, TMVP: 4, DPOY: 2.5, FOY: 2, NC: 1.5, FF: 0.4 }, o = [], seen = {};
    const add = (id, name, col, u) => { if (!col || seen[id]) return; let v = 0; (col.aw || []).forEach(a => { v += W[a[1]] || 0; }); if (v < 4) return; seen[id] = 1; const h = St.honours(col).filter(x => x.c !== 'FF').slice(0, 3); o.push({ id, name, u, v, res: h.map(x => (x.n > 1 ? x.n + '× ' : '') + x.name).join(' · ') }); };
    st().league.teams.forEach(t => t.roster.forEach(p => add(p.id, p.name, p.col, X.lastSchool(p.col)))); Object.keys(c.ar).forEach(id => add(id, c.ar[id].n, c.ar[id].c, X.lastSchool(c.ar[id].c))); c.pl.forEach(k => add(k.id, X.name(k), k, k.u));
    return o.sort((a, b) => b.v - a.v).slice(0, 50);
  }

  // ------------------------------------------------------------------ a school
  function school(u) {
    const c = C(), s = sc(u), l = L(u), r = X.rankOf(c, u), T = c.tr, bar = (lab, v, txt) => `<div class="cg-bar"><small>${lab}</small><i><u style="width:${Math.round(v)}%"></u></i><b>${txt}</b></div>`;
    const word = v => v >= 90 ? 'Elite' : v >= 75 ? 'Strong' : v >= 58 ? 'Solid' : v >= 40 ? 'Modest' : 'Humble';
    const R = X.rosters(c)[u].slice().sort((a, b) => (b.S[0] ? b.S[2] / b.S[0] : 0) - (a.S[0] ? a.S[2] / a.S[0] : 0) || b.r - a.r), com = c.hs.filter(k => k.cm === u), inn = (c.por || []).filter(p => p.to === u).map(p => X.index(c)[p.id]).filter(Boolean), out = (c.por || []).filter(p => p.fr === u).length;
    const g = St.results(c, u).slice().reverse(), nx = St.nextGame(c, u), al = St.alumni(st(), u), old = St.oldTitles(u), ti = old.concat(s.ti.map(St.year));
    const hs = s.hs.slice().reverse(), RES = ['', 'Round of 32', 'Round of 16', 'Quarterfinals', 'Final Four', 'Runner-up', 'CHAMPIONS'];
    return `<div class="cg-top" style="--tc:${l.primary};--t2:${l.secondary}">${logo(u, 'xl')}<div><small>${esc(l.town)}, ${esc(D.STATES[l.state][1])}</small><h2>${esc(l.name)}</h2><b>${esc(l.nick)}</b><span>${tierTag(u)}<em>${esc(D.CONFS[s.c].name)}</em></span></div></div>
      <div class="card cg-now"><div><b>${rec(u)}</b><small>RECORD</small></div><div><b>${s.cw}-${s.cl2}</b><small>CONFERENCE</small></div><div><b>${r <= 64 ? '#' + r : '–'}</b><small>RANK OF 64</small></div><div><b>${ti.length}</b><small>TITLES</small></div></div>
      <p class="cg-about">${esc(l.about)}</p>
      ${sec('THE PROGRAM')}<div class="card">${bar('PRESTIGE', s.pr, word(s.pr))}${bar('NIL BUDGET', Math.min(100, Math.log(Math.max(60, s.nil) / 100) / Math.log(150) * 100), money(s.nil))}${bar('FANS', s.fan, word(s.fan))}${bar('HISTORY', s.hi, word(s.hi))}${bar('RECRUITING', s.rc, word(s.rc))}${bar('DEVELOPMENT', s.dv, word(s.dv))}
        <div class="cg-co"><small>HEAD COACH</small><b>${esc(s.co.n)}</b><span>${s.co.h >= c.s && !s.co.w ? 'First season here' : 'Here since ' + St.year(s.co.h)} · ${esc(Co.STYLES[s.co.st])}${s.co.coy ? ' · ' + s.co.coy + '× Coach of the Year' : ''}</span></div></div>
      ${sec('ROSTER', c.ph === 'closed' || c.ph === 'summer' ? 'THIS SEASON' : '')}<div class="card flush cg-list">${R.map(k => prow(k, { sub: `#${k.no} · ${k.p} · ${Co.CLS_S[k.y]} · ${U.ht(X.ht(k))}${k.lv === 'P' ? ' · IN THE PORTAL' : k.lv === 'D' ? ' · DECLARED' : k.inj > c.w ? ' · INJURED' : ''}` })).join('')}</div>
      ${com.length || inn.length ? sec('ON THE WAY', com.length + inn.length + ' SIGNED') + `<div class="card flush cg-list">${com.map(recruitRow).join('')}${inn.map(k => prow(k, { u, sub: `${k.p} · ${Co.CLS_S[k.y]} · transfer from ${esc(L(k.u).short)}` })).join('')}</div>` : ''}${out ? `<p class="dim sm center">${out} player${out > 1 ? 's' : ''} left through the portal this year.</p>` : ''}
      ${nx || g.length ? sec('SCHEDULE') + `<div class="card flush cg-gl">${nx ? `<button data-cg="school:${nx.opp}"><i>NEXT</i><span>${nx.home ? 'vs' : 'at'}</span>${logo(nx.opp, 'xs')}<b>${esc(L(nx.opp).short)}</b>${rk(nx.opp)}</button>` : ''}${g.map((x, i) => `<button data-cg="school:${x.opp}" class="${i > 7 ? 'more' : ''}"><i class="${x.us > x.them ? 'w' : 'l'}">${x.us > x.them ? 'W' : 'L'}</i><span>${x.lab || (x.home ? 'vs' : 'at')}</span>${logo(x.opp, 'xs')}<b>${esc(L(x.opp).short)}</b>${rk(x.opp)}<em>${x.us}-${x.them}</em></button>`).join('')}${g.length > 8 ? `<button class="all" data-cg="more">ALL ${g.length} GAMES</button>` : ''}</div>` : ''}
      ${al.length ? sec('IN THE PROS', al.length + ' ON FILE') + `<div class="card flush cg-al">${al.slice(0, 12).map(a => `<button ${a.id === 'me' ? 'data-cg="me"' : `data-cg="person:${esc(a.id)}"`}><b>${esc(a.name)}</b><small>${esc(a.pos)} · ${esc(a.x)}</small></button>`).join('')}</div>` : ''}
      ${s.re.length ? sec('RETIRED NUMBERS') + `<div class="cg-ret">${s.re.map(x => `<button data-cg="person:${esc(x[0])}" style="--tc:${l.primary};--t2:${l.secondary}"><b>${x[2]}</b><small>${esc(x[1])}</small></button>`).join('')}</div>` : ''}
      ${ti.length ? sec('NATIONAL CHAMPIONSHIPS') + `<div class="cg-ban">${ti.map(y => `<i style="--tc:${l.primary};--t2:${l.secondary}">${y}</i>`).join('')}</div>` : ''}
      ${sec('SCHOOL RECORDS')}${recTable(s.rec, false)}
      ${hs.length ? sec('YEAR BY YEAR') + `<div class="card flush"><table class="tbl stand cg-tbl"><thead><tr><th>YEAR</th><th>W-L</th><th>RANK</th><th class="l">TOURNAMENT</th></tr></thead><tbody>${hs.map(h => `<tr><td class="n">${St.year(h[0])}</td><td class="n">${h[1]}-${h[2]}</td><td>${h[3]}</td><td class="l ${h[4] === 6 ? 'g' : ''}">${RES[h[4]] || '–'}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <p class="dim sm center">${s.ap.length + ' tournament appearance' + (s.ap.length === 1 ? '' : 's')} and ${s.ff.length} Final Four${s.ff.length === 1 ? '' : 's'} on record. ${s.dr || 0} player${s.dr === 1 ? '' : 's'} drafted${s.n1 ? ', ' + s.n1 + ' at No. 1' : ''}.</p>`;
  }

  // ------------------------------------------------------------------ a person
  function lineTable(col, now) {   // now: the season he is in the middle of, if he is still in school
    const a = St.lines(col); if (!a.length) return '';
    const cell = (x, k) => `<td class="${k === 'pts' ? 'k' : ''}">${f1(x[k])}</td>`;
    return `<div class="st-scroll"><table class="st-tbl"><thead><tr><th class="yr">SEASON</th><th>GP</th><th>MIN</th><th class="k">PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>FG%</th><th>3P%</th><th>FT%</th><th>TOV</th></tr></thead><tbody>${a.map(x => `<tr><th class="yr"><b>${St.yr(x.s)}</b><span>${esc(L(x.u).abbr)} ${Co.CLS_S[x.y] || ''}</span></th>${x.gp ? `<td>${x.gp}</td>${['min', 'pts', 'reb', 'ast', 'stl', 'blk', 'fg', 'tp', 'ft', 'tov'].map(k => cell(x, k)).join('')}` : `<td colspan="11" class="dnp">${x.s === now ? (C().w ? 'YET TO PLAY THIS SEASON' : 'SEASON STARTS SOON') : 'DID NOT PLAY'}</td>`}</tr>`).join('')}</tbody></table></div>`;
  }
  function person(id) {
    const s = st(), c = C(), Q = St.person(s, id); if (!Q) return none('That player has left the record books.');
    const col = Q.col, k = Q.k, u = Q.u, cl = u >= 0 ? L(u) : null, look = Q.look || { skin: 2, hair: 'buzz', hairColor: '#1a1a1a', heightIn: 78, weightLb: 210, wingspanIn: 82 }, hs = col && col.hs >= 0 ? D.HIGH[col.hs] : null;
    const sub = Q.kind === 'hs' ? `High school senior · ${Q.pos}` : Q.kind === 'col' ? `#${Q.no} · ${Q.pos} · ${Co.CLS[k.y]}` : Q.kind === 'pro' ? `${Q.pos} · ${Q.team ? esc(Q.team.city + ' ' + Q.team.name) : Q.abroad ? 'Playing overseas' : 'Free agent'}` : `${Q.pos}${Q.abroad ? ' · Playing overseas' : Q.pro ? ' · Retired from the pros' : ' · College legend'}`;
    const r = k && k.y ? St.row(s, k) : null, strip = r && r.gp ? `<div class="st-strip"><div class="st-sh"><span>${St.yr(c.s)} SEASON</span><small>${r.gp} GP · ${Co.GAME_MIN}-MIN GAMES</small></div><div class="st-cells">${[['PPG', r.pts], ['RPG', r.reb], ['APG', r.ast], ['FG%', r.fg], ['3P%', r.tp], ['MPG', r.min]].map(x => `<div><b>${f1(x[1])}</b><small>${x[0]}</small></div>`).join('')}</div></div>` : '';
    const pick = k && k.y ? (c.mock || []).indexOf(k.id) : -1, dr = k && k.y && (pick >= 0 || k.s2 >= 7) ? St.draftReport(s, k) : null, dc = k && (c.dec || []).filter(d => d[0] === k.id)[0];
    const pg = k && k.y && k.S ? St.progress(s, k) : [], hl = col && col.hl, ho = col ? St.honours(col) : [], tie = St.ties(s, Q), tl = St.timeline(s, Q), lean = k && !k.y && k.cm == null ? St.leaning(s, k) : null;
    return `<div class="cg-top pp" style="--tc:${cl ? cl.primary : '#4a4580'};--t2:${cl ? cl.secondary : '#f4f1ff'}">${U.pfImg(look, kit(u, Q.no), 'big')}<div><small>${sub}</small><h2>${esc(Q.name)}</h2>${k ? gen(k) : ''}${cl ? `<button class="cg-sl" data-cg="school:${u}">${logo(u, 'xs')}${esc(Q.kind === 'hs' ? 'Committed to ' + cl.short : cl.name)}</button>` : Q.kind === 'hs' ? '<b>Uncommitted</b>' : ''}</div></div>
      ${col && !col.pro ? `<div class="card cg-sr">${Q.kind === 'col' ? `<div><small>RATING TODAY</small>${stars(k.s2, 'lg')}</div>` : col.L.length ? `<div><small>FINAL COLLEGE RATING</small>${stars(col.s2, 'lg')}</div>` : ''}<div><small>OUT OF HIGH SCHOOL</small>${stars(col.h, 'lg')}${col.hr ? `<em>No. ${col.hr} in the country</em>` : ''}</div></div>` : ''}
      <div class="card cg-now four"><div><b>${U.ht(look.heightIn)}</b><small>HEIGHT</small></div><div><b>${look.weightLb}</b><small>LB</small></div><div><b>${U.ht(look.wingspanIn)}</b><small>WINGSPAN</small></div><div><b>${Q.age || '–'}</b><small>AGE</small></div></div>
      ${strip}${compSec(Q)}${favSec(Q)}${k ? sec('SCOUTING REPORT') + `<div class="card cg-rep">${twistRows(Q)}${esc(St.report(s, k))}</div>` : col && col.rp ? sec('SCOUTING REPORT', 'COMING OUT OF COLLEGE') + `<div class="card cg-rep">${twistRows(Q)}${esc(col.rp)}</div>` : ''}
      ${k ? sec('ATHLETICISM, IQ AND BUILD', 'PRO SCALE') + `<div class="card">${toolsHTML(X.TL.rows(X.asP(k)))}</div>` : ''}
      ${dr ? sec('DRAFT STOCK') + `<div class="card cg-ds"><div class="cg-dh"><b>${pick >= 0 ? 'Projected No. ' + (pick + 1) : 'Outside the top 60'}</b><span>${esc(dr.role)}</span></div>${dc ? `<p class="cg-dc">${dc[1] ? 'Declared for the draft.' : 'Going back to school.'}</p>` : ''}<ul>${dr.plus.map(x => `<li class="p">${esc(x)}</li>`).join('')}${dr.minus.map(x => `<li class="m">${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${lean ? sec('WHERE HE IS LEANING') + `<div class="card cg-ln">${lean.length ? lean.map(x => `<button data-cg="school:${x.u}">${logo(x.u, 'sm')}<b>${esc(L(x.u).short)}</b><i><u style="width:${x.pct}%"></u></i><em>${x.pct}%</em><small>NIL ${money(x.nil)}</small></button>`).join('') : '<p class="dim">No offers yet.</p>'}</div>` : k && !k.y && k.of && k.of.length > 1 ? sec('OFFERS HE TURNED DOWN') + `<div class="card cg-ln">${k.of.slice(1).map(x => `<button data-cg="school:${x[0]}">${logo(x[0], 'sm')}<b>${esc(L(x[0]).short)}</b><small>NIL ${money(x[1])}</small></button>`).join('')}</div>` : ''}
      ${pg.length ? sec('HIS PROGRESS', k.y === 1 && pg[0].c === 'hs' ? 'HIGH SCHOOL TO COLLEGE' : 'THIS SEASON') + `<div class="card flush"><table class="tbl cg-tbl cg-prg"><thead><tr><th class="l"></th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th></tr></thead><tbody>${pg.map(x => `<tr class="${x.c}"><td class="l">${x.l}</td>${x.v.map((v, i) => `<td class="n">${f1(v)}${i === 1 && x.d ? `<i class="${x.d > 0 ? 'up' : 'dn'}">${x.d > 0 ? '▲' : '▼'}${f1(Math.abs(x.d))}</i>` : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
      ${ho.length ? sec('HONORS') + `<div class="card cg-hon">${ho.map(h => `<div class="${h.c}"><b>${h.n > 1 ? h.n + '× ' : ''}${esc(h.name)}</b><small>${h.years.join(', ')}</small></div>`).join('')}</div>` : ''}
      ${col && col.L.length ? sec('COLLEGE STATISTICS') + `<div class="card flush">${lineTable(col, Q.kind === 'col' && c.ph === 'season' ? c.s : null)}</div>` : ''}
      ${tl.length ? sec('HIS PATH') + `<div class="card cg-tl">${tl.map(x => `<div><i>${x.s == null ? '' : St.year(Math.floor(x.s))}</i><span>${esc(x.t)}${x.cls != null ? btn('class:' + x.cls + '~' + esc(id), 'VIEW DRAFT', 'sm teal cg-vd') : ''}</span></div>`).join('')}</div>` : ''}
      ${hs ? sec('BACKGROUND') + `<div class="card cg-bg"><div><small>HOMETOWN</small><b>${esc(X.town(col.ct))}</b></div><div><small>HIGH SCHOOL</small><b>${esc(hs[0])}</b><em>${esc(St.place(hs))}</em></div>${hl ? `<div><small>SENIOR YEAR</small><b>${hl[0]} pts · ${hl[1]} reb · ${hl[2]} ast</b><em>${hl[3]} stl · ${hl[4]} blk · ${hl[5]}% FG</em></div>` : ''}${St.honoursHS(col.ha).length ? `<div><small>ACCOMPLISHMENTS</small><b>${esc(St.honoursHS(col.ha).join(', ').replace(/^./, m => m.toUpperCase()))}</b></div>` : ''}${k && k.y ? `<div><small>NIL THIS YEAR</small><b>${money(k.nl || 0)}</b></div>` : ''}</div>` : ''}
      ${tie.length ? sec('CONNECTIONS') + `<div class="card flush cg-al">${tie.map(t => `<button ${t.id && St.person(s, t.id) ? `data-cg="person:${esc(t.id)}"` : 'disabled'}><b>${esc(t.n)}</b><small>${esc(t.t)}${t.x ? ' · ' + esc(t.x) : ''}</small></button>`).join('')}</div>` : ''}
      ${Q.kind === 'pro' && Q.team || Q.ret && Q.ret.hof ? btn('pro:' + id, 'PRO CARD', 'wide teal') : ''}`;
  }

  // ------------------------------------------------------------------ v152: a draft class, years later. a = 'season~the player it was opened from'
  const fame = v => [[v[2], '× MVP'], [v[1], '× All-Star'], [v[3], v[3] === 1 ? ' title' : ' titles']].filter(x => x[0]).slice(0, 2).map(x => x[0] + x[1]).join(' · ');
  function draftClass(a, act) {   // act: the taps are the hub's own (v160, a season's card in LEAGUE > HISTORY)
    const i = a.indexOf('~'), s = +(i < 0 ? a : a.slice(0, i)), from = i < 0 ? '' : a.slice(i + 1), K = St.draftClass(st(), s); if (!K.picks.length && !K.und.length) return none('Nobody kept the books that year.');
    if (act) { const n = K.picks.length; K.picks = K.picks.filter(x => x.me || x.p || St.person(st(), x.id)); if (n > K.picks.length) K.part = 1; }   // Shine: a deleted player doesn't show up
    const row = x => {
      const by = U.teamById(x.tid), Q = x.me ? null : x.p ? { look: x.p.look } : St.person(st(), x.id), me = st().player, now = x.me ? U.teamById(me.teamId) : x.team, look = x.me ? me.look : Q && Q.look, no = x.me ? me.number : x.p ? x.p.number : Q && Q.no;
      const h = x.p ? fame([0, x.p.as || 0, x.p.mvp || 0, x.p.rings || 0]) : x.end ? fame(x.end) : '', n = x.end && x.end[0];
      const right = x.me ? `<b>YOU</b><small>${now ? esc(now.abbr) : ''}</small>` : x.p ? `<b>${x.p.ovr}</b><small>${x.team ? 'OVR · ' + esc(x.team.abbr) : x.abroad ? 'OVERSEAS' : 'FREE AGENT'}</small>` : `<small>OUT OF THE LEAGUE</small>${n ? `<small>${n} season${n === 1 ? '' : 's'}</small>` : ''}`;
      return `<button class="cg-p cg-dcr ${x.id === from ? 'on' : ''}" ${act ? (x.me || Q ? `data-act="pcid" data-arg="${esc(x.id)}"` : 'disabled') : x.me ? 'data-cg="me"' : Q ? `data-cg="person:${esc(x.id)}"` : 'disabled'}><span class="cg-n">${x.pick || '–'}</span>${by ? U.logo(by, 'sm') : ''}${look ? U.pfImg(look, U.kitOf(now || by || team(0), no), 'sm') : '<span class="pf sm"></span>'}
        <span class="cg-pm"><b>${esc(x.name)}</b><small>${logo(x.u, 'xs')}${x.u >= 0 ? esc(L(x.u).short) + ' · ' : ''}${esc(x.pos)}</small>${h ? `<em>${h}</em>` : ''}</span><span class="cg-pv">${right}</span></button>`;
    };
    const list = p => `<div class="card flush cg-list">${p.map(row).join('')}</div>`, one = K.picks.filter(x => x.pick <= 30), two = K.picks.filter(x => x.pick > 30);
    return sec(St.year(s) + ' DRAFT CLASS', 'WHERE THEY ARE NOW') + (one.length ? list(one) : '') + (two.length ? sec('SECOND ROUND') + list(two) : '') + (K.und.length ? sec('WENT UNDRAFTED', 'IN THE PROS NOW') + list(K.und) : '')
      + (K.part ? '<p class="dim sm center">Some picks from this draft left the league before its records were kept.</p>' : '') + '<p class="dim sm center">The logo by the pick is the team that drafted him. Tap a player for his page.</p>';
  }

  // ------------------------------------------------------------------ the screen
  function render(keep) {
    const p = stack[stack.length - 1], body = el.querySelector('.cg-body'), c = C(); if (!p) return;
    let h; try { h = p.k === 'school' ? school(+p.a) : p.k === 'person' ? person(p.a) : p.k === 'comp' ? comp(p.a) : p.k === 'class' ? draftClass(p.a) : (P[p.k] || P.home)(); } catch (e) { console.error(e); h = none('Something went wrong here.'); }
    el.querySelector('.cg-st').textContent = St.year(c.s) + ' · ' + St.status(c);
    el.querySelectorAll('.cg-tabs button').forEach(b => b.classList.toggle('on', stack[0] && b.dataset.cg === 'go:' + stack[0].k));
    const on = el.querySelector('.cg-tabs .on'), tb = el.querySelector('.cg-tabs'); if (on && !keep) tb.scrollLeft = on.offsetLeft - tb.clientWidth / 2 + on.offsetWidth / 2;
    const y = body.scrollTop, cx = body.querySelector('.cg-chips'), xs = cx ? cx.scrollLeft : 0; body.innerHTML = h; body.scrollTop = keep ? y : p.y || 0; if (p.at) { p.at = 0; const on = body.querySelector('.cg-dcr.on'); if (on) body.scrollTop = Math.max(0, on.getBoundingClientRect().top - body.getBoundingClientRect().top - (body.clientHeight - on.offsetHeight) / 2); } const c2 = body.querySelector('.cg-chips'); if (c2 && keep) c2.scrollLeft = xs;
  }
  function push(k, a) { const b = el.querySelector('.cg-body'); if (stack.length) stack[stack.length - 1].y = b.scrollTop; stack.push({ k, a, y: 0, at: k === 'class' }); if (stack.length > 30) stack.splice(1, 1); render(); }
  function back() { if (stack.length > 1) { stack.pop(); render(); } else close(); }
  function act(a) {
    const i = a.indexOf(':'), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? '' : a.slice(i + 1); U.tap();
    if (k === 'close') return close(); if (k === 'back') return back(); if (k === 'more') { const g = el.querySelector('.cg-gl'); if (g) g.classList.add('open'); return; }
    if (k === 'go') { stack = [{ k: v, y: 0 }]; return render(); }
    if (k === 'set') { const j = v.indexOf(':'), f = v.slice(0, j), x = v.slice(j + 1); F[f] = f === 'conf' ? (x === '' ? null : +x) : x; return render(true); }
    if (k === 'pro') return U.openCard(v); if (k === 'me') return U.openCard('me');
    if (k === 'comp' && stack.length && stack[stack.length - 1].k === 'comp') { stack[stack.length - 1] = { k, a: v, y: 0 }; return render(); }
    if (k === 'school' || k === 'person' || k === 'comp' || k === 'class') push(k, v);
  }
  function open(page, arg) {
    if (!U || !st()) return false; if (!Co.tick(st())) return false; if (!el) Cm.fresh(); const n0 = el;
    if (!el) {
      el = document.createElement('div'); el.className = 'cg';
      el.innerHTML = `<header><button class="btn ibtn" data-cg="back" aria-label="Back">‹</button><div><b>COLLEGE</b><small class="cg-st"></small></div><button class="btn ibtn" data-cg="close" aria-label="Close">×</button></header><nav class="cg-tabs">${PAGES.map(p => `<button data-cg="go:${p[0]}">${p[1]}</button>`).join('')}</nav><div class="cg-body"></div>`;
      el.addEventListener('click', e => { const b = e.target.closest('[data-cg]'); if (b && !b.disabled) act(b.dataset.cg); });
      U.app.appendChild(el); if (U.sleep) U.sleep(true);
    }
    if (page === 'school' || page === 'person') { if (!n0) stack = [{ k: page, a: arg, y: 0 }]; else { push(page, arg); return true; } } else stack = [{ k: page || 'home', y: 0 }];
    render(); return true;
  }
  function close() { if (!el) return; const e = el; el = null; stack = []; e.classList.add('out'); setTimeout(() => e.remove(), 140); if (U.sleep) U.sleep(false); if (onShut) onShut(); }

  // small pieces the rest of the game shows
  function boardBtn(s) {   // the draft board, one tap from the hub all year
    const c = s.col, done = s.fo && s.fo.lastDraft && s.fo.lastDraft.s === c.s && c.ph !== 'season', k = !done && c.mock && X.index(c)[c.mock[0]];
    return `<button class="btn wide cg-bb" data-act="college" data-arg="mock"><span>${St.year(c.s)} DRAFT BOARD</span><small>${done ? 'SEE THE RESULTS' : k ? 'NO. 1: ' + esc(X.name(k)) + ' · ' + esc(L(k.u).short) : ''}</small></button>`;
  }
  function hubCard(s) {   // the door in the hub, with the day's headline
    if (!Co.tick(s)) return ''; const c = s.col, n = c.news.find(x => !/^COMMITMENT|^STUNNER: No\. \d+ recruit/.test(x.t)) || c.news[0]; return `<button class="card cg-door" data-act="college"><span class="cg-dt"><b>COLLEGE BASKETBALL</b><small>${esc(St.year(c.s) + ' · ' + St.status(c))}</small></span>${n ? `<span class="cg-dn">${n.u != null ? logo(n.u, 'sm') : ''}<em>${esc(n.t)}</em></span>` : ''}</button>${boardBtn(s)}`;
  }
  // on a pro's card: where he came from
  function proCard(p) {
    const col = p && p.col; if (!col) return ''; if (col.pro) return `<div class="cg-pc"><div class="sec">BEFORE THE PROS</div><p>Turned professional overseas at sixteen, in ${esc(X.town(col.ct))}. He never played college ball.</p></div>`;
    const u = X.lastSchool(col), hs = D.HIGH[col.hs], us = []; col.L.forEach(l => { if (us.indexOf(l[1]) < 0) us.push(l[1]); }); const a = St.lines(col).filter(x => x.gp), b = a[a.length - 1], h = St.honours(col).filter(x => x.c !== 'FF').slice(0, 2);
    return `<div class="cg-pc"><div class="sec">BEFORE THE PROS</div><div class="cg-pcr">${logo(u, 'lg')}<div><b>${us.map(x => esc(L(x).name)).join(', ')}</b><small>${esc(X.town(col.ct))} · ${esc(hs ? hs[0] : '')}</small><small class="s">${stars(col.h)}<i>out of high school</i></small>${b ? `<small>${f1(b.pts)} pts · ${f1(b.reb)} reb · ${f1(b.ast)} ast in his last college season</small>` : ''}${col.gen === 1 ? '<small class="g">Came in as a generational prospect</small>' : ''}${h.length ? `<small class="g">${h.map(x => (x.n > 1 ? x.n + '× ' : '') + esc(x.name)).join(' · ')}</small>` : ''}</div></div>${(c => c ? `<button class="cg-was" data-act="pcid" data-arg="${esc(c[0])}">Scouts compared him to <b>${esc(c[1])}</b></button>` : '')(col.cc || col.cp)}</div>`;
  }

  window.HR.CollegeUI = { bind: h => { U = h; const r = document.documentElement.style; r.setProperty('--star', `url(${U.glyphURL('star', '#ffd23f')})`); r.setProperty('--star0', `url(${U.glyphURL('star', '#3d3870')})`); }, open, close, back, genTag, isOpen: () => !!el, refresh: () => { if (el) render(true); }, hubCard, proCard, classOf: s => U && st() && Co.tick(st()) ? draftClass(String(s), 1) : '', colOf: id => { const A = st() && C() && C().ar[id]; return A ? A.c : null; }, toolsHTML, stars, logo, onClose: f => { onShut = f; }, act };
})();
