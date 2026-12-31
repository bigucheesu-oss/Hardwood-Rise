// Hardwood Rise — HR.HistoryUI (v159): the screens of the league's memory. LEAGUE > HISTORY (seasons, teams, coaches, awards), RECORDS and HALL, and a
// team's own history. Words and HTML only: history.js keeps the numbers, ui.js hands over its helpers (`make`) and does the taps.
(function (HR) {
  'use strict';
  function make(U) {
    const { esc, logo, ico, glyph, pfImg, bodyImg, kitOf, yr, none, subPages, q, isCm, meTid, teamById, known } = U, H = () => HR.History, num = v => H().num(v);
    const pct = v => v >= 0.9995 ? '1.000' : v.toFixed(3).replace(/^0/, ''), S = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
    const two = t => `<span class="hy-nm"><b class="w">${esc(t.name)}</b><b class="a">${esc(t.abbr)}</b></span>`;
    const man = (id, name, cls) => known(id) ? `<button class="hy-who ${cls || ''}" data-act="pcid" data-arg="${esc(id)}">${esc(name)}</button>` : `<span class="hy-who ${cls || ''}">${esc(name)}</span>`;

    // ---- SEASONS: who won it, how good they were, who they beat
    function seasons() {
      const L = q('bookSeasons') || []; if (!L.length) return none('The first champion is crowned at the end of this season.');
      const side = (t, r, w) => t ? `<div class="hy-t ${w ? 'w' : ''}">${logo(t, 'sm')}<span class="hy-nm"><b class="w">${esc(t.name)}</b><b class="a">${esc(t.abbr)}</b>${r ? `<small>${r[2] ? '#' + r[2] + '<s> ·</s> ' : ''}${r[0]}-${r[1]}</small>` : ''}</span></div>` : '<span class="hy-no">Not on file</span>';
      const top = s => (q('seasonStories', s) || [])[0];
      return `<div class="hy-list"><div class="hy-h"><span>YEAR</span><span>CHAMPION</span><span></span><span>OPPONENT</span></div>${L.map(c => `<button class="hy-row ${c.team.id === meTid() ? 'me' : ''}" data-act="hsea" data-arg="${c.season}" aria-label="${yr(c.season)}: ${esc(c.team.name)}">
        <i>${yr(c.season)}</i>${side(c.team, c.rec, 1)}<em>${c.sc ? c.sc.join('-') : ''}</em>${side(c.opp, c.orec)}${top(c.season) ? `<span class="hy-tale">${esc(top(c.season).head)}</span>` : ''}</button>`).join('')}</div><p class="dim sm center">Tap a season for its awards, every team's record and roster, and the draft.</p>`;
    }
    // v164: what the league remembers about it (stories.js)
    function stories(s) {
      const L = q('seasonStories', s) || [];
      return L.map(x => { const t = teamById(x.id), k = !t && known(x.id); return `<${k || t ? 'button' : 'div'} class="hy-st" ${k ? `data-act="pcid" data-arg="${esc(x.id)}"` : t ? `data-act="teamm" data-arg="${esc(x.id)}"` : ''}><b>${esc(x.head)}</b><span>${esc(x.text)}</span></${k || t ? 'button' : 'div'}>`; }).join('');
    }
    const FACE = [6, 1, 0, 7, 2, 8, 3, 4, 5];
    function roll(h) {   // one season's honour roll
      const T = HR.Awards.titles, w = x => { const t = teamById(x[2]); return `<p>${t ? logo(t, 'xs') : ''}${/^c:/.test(x[0]) ? `<span class="hy-who">${esc(x[1])}</span>` : man(x[0], x[1])}<small>${esc(t ? t.abbr : '')}</small></p>`; };
      return `<div class="hy-roll">${FACE.filter(i => h[i]).map(i => `<div class="${i >= 3 && i <= 5 ? 'five' : ''}"><small>${esc(T[i])}</small>${h[i].map(w).join('') || '<p class="dim">Nobody</p>'}</div>`).join('')}</div>`;
    }
    function season(s) {   // the card behind a row
      const c = (q('bookSeasons') || []).find(x => x.season === +s); if (!c) return null;
      const tales = stories(c.season), T = (tales ? [['sy', 'STORY', `<div class="hy-stl">${tales}</div>`]] : []).concat([['aw', 'AWARDS', (c.fmvp ? `<div class="hy-roll"><div><small>Finals MVP</small><p>${man(c.fmvp[0], c.fmvp[1])}</p></div></div>` : '') + (c.honors ? roll(c.honors) : '<p class="dim center">The awards of that season are not on file.</p>')], ['bk', 'BRACKET', bracket(c.season)], ['st', 'STANDINGS', table1(c)], ['dr', 'DRAFT', draft(c.season)]]);
      return { title: yr(c.season) + ' SEASON', html: `<div class="hy-sea" style="--tc:${c.team.primary}">${logo(c.team, 'lg')}<div><small>CHAMPIONS</small><b>${esc(c.team.city + ' ' + c.team.name)}</b>
          <span>${c.rec ? `${c.rec[0]}-${c.rec[1]}` : ''}${c.sc && c.opp ? ` · beat the ${esc(c.opp.name)} ${c.sc.join('-')}` : ''}</span></div></div>
        <div class="subtabs hy-tabs" role="tablist" aria-label="Season pages">${T.map(([k, lab], i) => `<button class="btn sm ${i ? '' : 'on'}" role="tab" aria-selected="${!i}" data-act="htab" data-arg="${k}">${lab}</button>`).join('')}</div>
        ${T.map(([k, , h], i) => `<div class="hy-tab" role="tabpanel" data-tab="${k}" ${i ? 'hidden' : ''}>${h}</div>`).join('')}` };
    }
    // v167: that season's playoffs, the way the bracket looked when it was over
    function bracket(s) {
      const V = q('bookBracket', s); if (!V) return '<p class="dim center">The bracket of that season was never saved.</p>';
      return U.tree(V, { tag: 'h' + s, year: yr(s) }) + `<p class="dim sm center">${V.kept ? 'Tap a series for its games.' : 'Put back together from that season\'s seeds and series. The play-in and the game scores were never saved.'}</p>`;
    }
    // v160: every team that season, best record first, and the roster behind it
    function table1(c) {
      const S1 = q('bookStandings', c.season); if (!S1) return '';
      return `<div class="hy-stl">${S1.list.map((x, i) => `<button class="hy-str ${x.team.id === meTid() ? 'me' : ''}" data-act="hros" data-arg="${c.season}:${esc(x.team.id)}"><i>${x.w == null ? '–' : i + 1}</i>${logo(x.team, 'sm')}<span class="hy-rw"><b>${esc(x.team.city + ' ' + x.team.name)}</b>${x.res == null ? '' : `<small class="${x.res === 6 ? 'ch' : ''}">${RES[x.res]}</small>`}</span><em>${x.w == null ? '–' : x.w + '-' + x.l}</em></button>`).join('')}</div>
        <p class="dim sm center">${S1.full ? '' : 'Most team records from this season were never saved. '}Tap a team for its roster that season.</p>`;
    }
    function draft(s) { return U.draftClass(s) || none(yr(s) + ' draft: not held yet.'); }
    function roster(s, tid) {
      const t = teamById(tid), R = t && q('bookRoster', s, tid); if (!R) return null; const x = ((q('bookStandings', s) || {}).list || []).find(x => x.team.id === tid);
      const row = p => { const look = p.look || U.lookOf(p.id); return `<button class="hy-ro ${p.id === 'me' ? 'me' : ''}" ${known(p.id) || U.lookOf(p.id) ? `data-act="pcid" data-arg="${esc(p.id)}"` : 'disabled'}>${look ? pfImg(look, kitOf(t, p.number), 'sm') : '<span class="pf sm"></span>'}
        <span class="hy-rw"><b>${esc(p.name)}</b><small>${esc(p.pos)}${p.avg ? ' · ' + [['pts', 0], ['reb', 1], ['ast', 2]].filter(k => p.avg[k[1]] != null).map(k => p.avg[k[1]].toFixed(1) + ' ' + k[0]).join(' · ') : ''}</small></span>${p.ovr == null ? '' : U.ovrBox(p.ovr)}</button>`; };
      return { title: yr(s) + ' ' + t.name.toUpperCase(), html: `<div class="hy-sea" style="--tc:${t.primary}">${logo(t, 'lg')}<div><small>${x && x.res != null ? esc(RES[x.res]).toUpperCase() : 'ROSTER'}</small><b>${esc(t.city + ' ' + t.name)}</b><span>${x && x.w != null ? x.w + '-' + x.l + (x.seed ? ' · #' + x.seed + ' seed' : '') : ''}</span></div></div>
        ${R.list.length ? `<div class="hy-stl">${R.list.map(row).join('')}</div>` : none('Nobody from this team is still on file.')}
        <p class="dim sm center">${R.rated ? 'The roster and ratings when that season ended.' : 'Ratings were not saved for this season. These are the players with that season still on file.'}</p>` };
    }
    // ---- TEAMS and COACHES: all-time tables
    const since = L => L.length && L[0].from > 1 ? ` Wins, playoffs and Finals are counted from ${yr(L[0].from)}. Titles go all the way back.` : '';
    function table(L, first, cols, label) {
      return `<div class="st-scroll hy-sc"><table class="st-tbl hy-tbl"><thead><tr><th class="yr">${label}</th>${cols.map(c => `<th class="${c[2] || ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${L.map((x, i) =>
        `<tr class="${x.team.id === meTid() ? 'me' : ''}" data-act="teamm" data-arg="${esc(x.team.id)}"><th class="yr"><div class="hy-c"><i>${i + 1}</i>${first(x)}</div></th>${cols.map(c => `<td class="${c[2] || ''}">${c[1](x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    const wl = [['W', x => num(x.w)], ['L', x => num(x.l)], ['WIN%', x => x.w + x.l ? pct(x.pct) : '–']], best = ['BEST', x => x.best ? x.best[1] + '-' + x.best[2] : '–'];
    function teams() {
      const L = q('bookTeams') || [];
      return table(L, x => logo(x.team, 'sm') + two(x.team), [['TITLES', x => x.ti, 'k'], ['FINALS', x => x.fin], ['PLAYOFFS', x => x.po], ...wl, best, ['YEARS', x => x.n], ['NUMBERS', x => x.rn]], 'TEAM')
        + `<p class="dim sm center">Swipe the table for the rest. Tap a team for its history.${since(L)}</p>`;
    }
    function coaches() {
      const L = q('bookCoaches') || [];
      return table(L, x => `${logo(x.team, 'sm')}<span class="hy-nm"><b>${esc(x.name)}</b><small>${esc(x.team.abbr)} · ${x.now ? 'since ' + yr(x.from) : yr(x.from) + ' to ' + yr(x.to)}</small></span>`,
        [['TITLES', x => x.ti, 'k'], ['AWARDS', x => x.coy], ...wl, ['PLAYOFF W-L', x => x.pw + '-' + x.pl], ['FINALS', x => x.fin], best], 'COACH') + `<p class="dim sm center">Swipe the table for the rest. AWARDS are Coach of the Year trophies.${since(L)}</p>`;
    }
    function awards() {
      const L = (q('bookSeasons') || []).filter(c => c.honors), seen = {}, now = U.rolls().filter(e => !L.some(c => c.season === e.season)).map(e => ({ season: e.season, honors: e.honors }));
      const all = now.concat(L).filter(c => !seen[c.season] && (seen[c.season] = 1)).sort((x, y) => y.season - x.season); if (!all.length) return none('The first awards are handed out at the end of this season.');
      return all.map((c, i) => `<details class="card aw-record hy-aw" ${i ? '' : 'open'}><summary>${ico('trophy', 'sm')}<span><b>${yr(c.season)}</b> ${esc((c.honors[6][0] || [])[1] || 'Nobody')}, MVP</span></summary>${c.fmvp ? `<div class="hy-roll"><div><small>Finals MVP</small><p>${man(c.fmvp[0], c.fmvp[1])}</p></div></div>` : ''}${roll(c.honors)}</details>`).join('');
    }

    // ---- RECORDS
    const V = { g: v => String(v), s: v => v.toFixed(1), c: num }, UNIT = { g: 'IN A GAME', s: 'A GAME', c: '' };
    function facts(k, e, on) {
      const t = teamById(e[4]), o = k === 'g' && e[5] ? teamById(e[5]) : null;
      return (t ? logo(t, 'xs') + esc(t.abbr) + ' · ' : '') + (k === 'c' ? num(e[5]) + ' games' + (on && on[e[1]] ? ' · <u>ACTIVE</u>' : ' · to ' + yr(e[3])) : yr(e[3]) + (o ? ' vs ' + esc(o.abbr) : '') + (k === 'g' && e[6] ? ' · playoffs' : ''));
    }
    function book(k, tid) {
      const R = q('bookRecords', tid); if (!R) return '';
      const h = R.stats.map(([s, lab]) => {
        const L = (R[k][s] || []), a = L[0]; if (!a) return '';
        const head = `<span class="hy-rv"><b>${V[k](a[0])}</b><small>${esc(lab.toUpperCase())}${UNIT[k] ? '<br>' + UNIT[k] : ''}</small></span>`;
        const who = e => `<span class="hy-rw">${man(e[1], e[2])}<small>${facts(k, e, R.on)}</small></span>`;
        return L.length < 2 ? `<div class="card hy-rec">${head}${who(a)}</div>` : `<details class="card hy-rd"><summary class="hy-rec">${head}<span class="hy-rw"><b>${esc(a[2])}</b><small>${facts(k, a, R.on)}</small></span><i class="chev"></i></summary>
          <ol>${L.slice(0, 10).map((e, i) => `<li class="${e[1] === 'me' ? 'me' : ''}"><i>${i + 1}</i>${who(e)}<b>${V[k](e[0])}</b></li>`).join('')}</ol></details>`;
      }).join('');
      return h || none(k === 'g' ? 'Single games go in the book from your next game on.' : 'The first records go in the book when this season ends.');
    }
    function teamRecs() {
      const R = q('bookRecords'); if (!R || !R.best.length) return none('Every team has a record to set. The first season goes in the book when it ends.');
      const list = (t, L) => `<div class="sec">${t}</div><div class="card hy-rd"><ol>${L.map((x, i) => `<li class="${x.team.id === meTid() ? 'me' : ''}"><i>${i + 1}</i>${logo(x.team, 'sm')}<span class="hy-rw"><button class="hy-who" data-act="teamm" data-arg="${esc(x.team.id)}">${esc(x.team.city + ' ' + x.team.name)}</button><small>${yr(x.x[0])} · ${RES[x.x[4]]}</small></span><b>${x.x[1]}-${x.x[2]}</b></li>`).join('')}</ol></div>`;
      const T = (q('bookTeams') || []).filter(x => x.ti).slice(0, 5);
      return list('BEST SEASONS', R.best) + list('WORST SEASONS', R.worst) + (T.length ? `<div class="sec">MOST TITLES</div><div class="card hy-rd"><ol>${T.map((x, i) => `<li><i>${i + 1}</i>${logo(x.team, 'sm')}<span class="hy-rw"><button class="hy-who" data-act="teamm" data-arg="${esc(x.team.id)}">${esc(x.team.city + ' ' + x.team.name)}</button></span><b>${x.ti}</b></li>`).join('')}</ol></div>` : '');
    }
    const RES = ['Missed the playoffs', 'Play-in', 'First round', 'Conference semis', 'Conference finals', 'Lost the Finals', 'Champions'];

    // ---- RETIRED NUMBERS
    const banner = (t, r) => { const k = known(r.id); return `<${k ? `button data-act="pcid" data-arg="${esc(r.id)}"` : 'div'} class="rn-ban" style="--tc:${t.primary};--t2:${t.secondary || '#f4f1ff'}"><b>${esc(r.number)}</b><span>${esc(String(r.name).split(' ').slice(1).join(' ') || r.name)}</span><small>${r.yrs ? S(r.yrs, 'yr') : ''}</small></${k ? 'button' : 'div'}>`; };
    const hung = (t, L) => `<div class="rn-w">${L.map(r => banner(t, r)).join('')}</div>`;
    function numbers() {
      const L = (q('bookNumbers') || []).sort((x, y) => (y.team.id === meTid()) - (x.team.id === meTid()));
      return (L.map(x => `<div class="card rn-c"><button class="rn-t" data-act="teamm" data-arg="${esc(x.team.id)}">${logo(x.team, 'sm')}<b>${esc(x.team.city + ' ' + x.team.name)}</b></button>${hung(x.team, x.list)}</div>`).join('')
        || none('No numbers are retired yet.')) + '<p class="dim sm center">A team retires a great player\'s number the summer he leaves the game. Nobody new on that team gets it again.</p>';
    }
    // ---- THE HALL: best first, like a plaque wall
    const CH = [['rings', 'CHAMP', '#ffd23f'], ['fmvp', 'FINALS MVP', '#ffb347'], ['mvp', 'MVP', '#ffe98a'], ['dpoy', 'DPOY', '#5cc8ff'], ['smoy', '6TH MAN', '#5ee08a'], ['roy', 'ROOKIE', '#ff9ad1'], ['mip', 'IMPROVED', '#c3a6ff'], ['alg', 'ALL-LEAGUE 1ST', '#f4f1ff'], ['alg2', '2ND', '#c9c3ff'], ['alg3', '3RD', '#a8a2d8'], ['as', 'ALL-STAR', '#ffd23f']];
    const chips = (x, skip) => CH.filter(c => x[c[0]] && !(skip && skip.includes(c[0]))).map(c => `<span class="hy-chip" style="--c:${c[2]}">${c[0] === 'as' ? glyph('star', c[2]) : c[0] === 'rings' ? ico('trophy', 'sm') : c[0] === 'mvp' ? glyph('crown', c[2]) : ''}<b>${x[c[0]]}×</b> ${c[1]}</span>`).join('');
    // five stars is the very top: 15 points gets a man in with three, every 20 more is half a star
    const stars = p => { const n = Math.min(10, 6 + Math.floor((p - 15) / 20)); return `<span class="hy-stars" aria-label="${n / 2} stars"><i style="width:${n * 10}%"></i></span>`; };
    function plaque(x, i) {
      const t = x.team; return `<button class="card hy-pl" data-act="pcid" data-arg="${esc(x.pid)}" style="--tc:${t ? t.primary : '#9d97c9'}"><span class="hy-pr"><b>#${i + 1}</b><small>${yr(x.cls)}</small></span>${pfImg(x.look || {}, kitOf(t, x.number), 'sm')}
        <span class="hy-pm"><span class="hy-pn"><b>${esc(x.name)}</b><small>${S(x.sn, 'season')}</small></span><span class="hy-ps">${esc(x.pos)}${t ? ' · ' + logo(t, 'xs') + esc(t.abbr) : ''}${stars(x.pts)}</span><span class="hy-chips">${chips(x)}</span></span></button>`;
    }
    // ---- one team: all time, the rafters, its own record book, year by year
    function team(tid, full) {
      const P = q('bookTeam', tid); if (!P) return ''; const a = P.all, t = P.team, cell = (v, l) => `<div><b>${v}</b><small>${l}</small></div>`;
      const top = `<div class="card"><small class="co-lab">ALL TIME · #${P.rank} IN THE LEAGUE</small><div class="hy-cells">${cell(num(a.w) + '-' + num(a.l), 'RECORD')}${cell(a.w + a.l ? pct(a.pct) : '–', 'WIN%')}${cell(a.po, 'PLAYOFFS')}${cell(a.fin, 'FINALS')}</div></div>`;
      const raf = P.numbers.length ? `<div class="card rn-c"><small class="co-lab">RETIRED NUMBERS</small>${hung(t, P.numbers)}</div>` : full ? '<div class="card"><small class="co-lab">RETIRED NUMBERS</small><p class="dim">None yet. A number goes up when a great player who starred here retires.</p></div>' : '';
      if (!full) return top + raf;
      const R = P.rec, line = (lab, e, k) => e ? `<li class="${e[1] === 'me' ? 'me' : ''}"><span class="hy-rw"><small>${lab}</small>${man(e[1], e[2])}<small>${k === 'c' ? num(e[5]) + ' games' : yr(e[3])}</small></span><b>${V[k](e[0])}</b></li>` : '';
      const recs = [['c', 'CAREER', ''], ['s', 'SEASON', ' a game'], ['g', 'GAME', '']].map(([k, lab, u]) => { const h = R.stats.map(([s, n]) => line(n + u, (R[k][s] || [])[0], k)).join(''); return h ? `<div class="sec">${lab} RECORDS</div><div class="card hy-rd"><ol class="nn">${h}</ol></div>` : ''; }).join('');
      const yrs = P.years.length ? `<div class="card flush"><table class="tbl stand hy-yy"><thead><tr><th>YEAR</th><th>W-L</th><th>SEED</th><th class="l">FINISH</th></tr></thead><tbody>${P.years.map((x, i) => `<tr class="${x[4] === 6 ? 'me' : ''}"><td class="n">${yr(x[0])}</td><td class="n">${x[1]}-${x[2]}</td><td class="n">${x[3] || '–'}</td><td class="l">${!i && !P.over ? 'In progress' : RES[x[4]]}</td></tr>`).join('')}</tbody></table></div>` : none('The first season goes here.');
      return { top: top + raf, recs: recs || none('The first records go in the book when this season ends.'), yrs };
    }
    return { season, roster, chips,
      history: () => subPages('hist', [['champs', 'SEASONS', seasons()], ['teams', 'TEAMS', teams()], ['coaches', 'COACHES', coaches()], ['awards', 'AWARDS', awards()]]),
      records: () => subPages('recs', [['career', 'CAREER', book('c')], ['season', 'SEASON', book('s')], ['game', 'GAME', book('g')], ['team', 'TEAM', teamRecs()]]),
      numbers, plaque, team };
  }
  HR.HistoryUI = { make };
})(window.HR = window.HR || {});
