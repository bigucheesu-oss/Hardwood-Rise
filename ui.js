// Hardwood Rivals — HR.UI v2: DOM screens, game flow, touch controls, boot.
window.HR = window.HR || {};
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rint = n => Math.floor(Math.random() * n);
  const pick = a => a[rint(a.length)];
  const reduced = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };

  let app, ui, state = null, tab = 'today', G = null, draft = null, offCache = null, dbgFast = false;

  // ------------------------------------------------------------------ module guards
  const Sim = () => window.HR.Sim;
  function sim(fn, ...a) {
    const S = Sim();
    if (!S || typeof S[fn] !== 'function') { console.warn('HR.Sim.' + fn + ' missing'); return undefined; }
    return S[fn](...a);
  }
  // optional sim calls: never warn, never throw
  function simQ(fn, ...a) {
    try { const S = Sim(); if (S && typeof S[fn] === 'function') return S[fn](...a); } catch (e) { console.warn('HR.Sim.' + fn, e); }
    return undefined;
  }
  function scene(fn, ...a) {
    try { const S = window.HR.Scene; if (S && typeof S[fn] === 'function') return S[fn](...a); } catch (e) { console.warn('HR.Scene.' + fn, e); }
    return undefined;
  }
  function sprite(fn, ...a) {
    try { const S = window.HR.Sprites; if (S && typeof S[fn] === 'function') return S[fn](...a) || null; } catch (e) { console.warn('HR.Sprites.' + fn, e); }
    return null;
  }
  function spr(key, fb) { const S = window.HR.Sprites; return (S && Array.isArray(S[key]) && S[key].length) ? S[key] : fb; }
  function save() { try { sim('save', state); } catch (e) { console.warn('save failed', e); } }

  // ------------------------------------------------------------------ attributes (contract v2, with fallbacks)
  const DEF_KEYS = ['layup', 'dunk', 'inside', 'mid', 'three', 'ft', 'dribble', 'pass', 'reb', 'perD', 'intD', 'steal', 'block'];
  const DEF_LABELS = { layup: 'Layup', dunk: 'Dunk', inside: 'Inside Finishing', mid: 'Mid Range', three: 'Three Pointer', ft: 'Free Throw', dribble: 'Dribbling', pass: 'Pass Accuracy', reb: 'Rebound', perD: 'Perimeter Defence', intD: 'Interior Defence', steal: 'Steal', block: 'Block' };
  const DEF_GROUPS = { Finishing: ['layup', 'dunk', 'inside'], Shooting: ['mid', 'three', 'ft'], Playmaking: ['dribble', 'pass'], Defence: ['perD', 'intD', 'steal', 'block'], Rebounding: ['reb'] };
  const MIDL = { perD: 'Perimeter D', intD: 'Interior D', inside: 'Inside Finish' };
  const SHORT = { layup: 'LAYUP', dunk: 'DUNK', inside: 'INSIDE', mid: 'MID', three: '3PT', ft: 'FT', dribble: 'HANDLE', pass: 'PASS', reb: 'REB', perD: 'PER D', intD: 'INT D', steal: 'STEAL', block: 'BLOCK' };
  const GICON = { Finishing: 'dunk', Shooting: 'three', Playmaking: 'pass', Defence: 'perD', Rebounding: 'reb' };
  const GCOL = { Finishing: '#ff5a4e', Shooting: '#ffd23f', Playmaking: '#2ec4b6', Defence: '#b48cff', Rebounding: '#d9893b' };
  const AK = () => { const S = Sim() || {}; return Array.isArray(S.ATTR_KEYS) && S.ATTR_KEYS.length ? S.ATTR_KEYS : DEF_KEYS; };
  const ALAB = k => ((Sim() || {}).ATTR_LABELS || DEF_LABELS)[k] || DEF_LABELS[k] || k;
  const AGROUPS = () => { const g = (Sim() || {}).ATTR_GROUPS; return g && typeof g === 'object' && Object.keys(g).length ? g : DEF_GROUPS; };
  const attrsOf = p => (p && (p.attrs || p.stats)) || {};
  const av = (p, k) => Math.round(+attrsOf(p)[k] || 0);
  function capOf(p, k) { const c = simQ('attrCap', p, k); return c == null || isNaN(+c) ? 99 : clamp(Math.round(+c), 25, 99); }
  // ------------------------------------------------------------------ archetypes (contract v3: family + tier + modifier, potential)
  // Every reader is guarded: a v2 archetype ({id,name,desc}) or a bare string still renders (no tier tag, no potential).
  const archT = k => { const T = (Sim() || {}).ARCH_TIERS, v = T && +T[k]; return v > 0 && v < 100 ? Math.round(v) : (k === 'full' ? 72 : 88); };
  const TIER_LAB = { 1: 'DEVELOPING', 2: 'ESTABLISHED', 3: 'ELITE' };
  function normArch(a) {
    if (!a) return null;
    if (typeof a === 'string') return { name: a, desc: '', tier: 0 };
    if (typeof a !== 'object' || !a.name) return null;
    const t = Math.round(+a.tier || 0);
    return Object.assign({}, a, { tier: t >= 1 && t <= 3 ? t : 0, fam: a.family || a.id || null });
  }
  function archOf(p) {
    if (!p) return { name: '—', desc: '', tier: 0 };
    const own = normArch(p.archetype);
    if (own) return own;
    return normArch(simQ('archetypeOf', attrsOf(p), p.look || {}, p.pos || p.position)) || { name: 'Prospect', desc: '', tier: 0 };
  }
  function potOf(p) {
    if (!p) return null;
    return normArch(p.potential) || normArch(simQ('potentialOf', attrsOf(p), p.look || {}, p.pos || p.position));
  }
  // family table: v3 {id, names:[basic, full], desc, keys, body?}; v2 {id, name, desc, keys?} also accepted
  function fams() {
    const A = (Sim() || {}).ARCHETYPES;
    return (Array.isArray(A) ? A : []).filter(f => f && (f.names || f.name)).map(f => {
      const n = Array.isArray(f.names) && f.names.length ? f.names : [f.name, f.name];
      return { id: f.id, basic: n[0] || n[1], full: n[1] || n[0], desc: f.desc || '', keys: Array.isArray(f.keys) ? f.keys.filter(k => DEF_LABELS[k] || AK().includes(k)) : [], body: f.body || '' };
    });
  }
  const famOf = id => (id == null ? null : fams().find(f => f.id === id) || null);
  const tierTag = (a, cls) => a && a.tier ? `<span class="tier t${a.tier} ${cls || ''}">${a.tier === 3 ? glyph('star', '#14122b') : ''}${TIER_LAB[a.tier]}</span>` : '';
  const nameLen = n => { const l = String(n || '').length; return l > 22 ? 'xl' : l > 14 ? 'l' : ''; };
  const tierMark = a => a && a.tier ? `<i class="tmk t${a.tier}" title="${TIER_LAB[a.tier]}"><i></i><i></i><i></i></i>` : '';
  const archSnap = p => { const a = archOf(p), q = potOf(p); return { id: a.fam || null, tier: a.tier, modifier: a.modifier || null, name: a.name, pot: q ? q.name : null }; };
  // ------------------------------------------------------------------ v4: attribute total + archetype facts
  // An archetype comes only from rating values: show WHICH ratings define it and the next step, never an average/OVR gate.
  const S4 = () => Sim() || {};
  // v16: a career made in the new builder has a build instead of the 1,040 total (the build is its own budget)
  const built = p => !!(p && p.build && typeof p.build === 'object');
  const totalMax = () => { if (state && built(state.player)) return 0; const t = +S4().TOTAL_MAX; return t > 0 && isFinite(t) ? Math.round(t) : 0; };
  function totalOf(a) { a = a || {}; const t = simQ('totalAttrs', a); return t != null && isFinite(+t) ? Math.round(+t) : AK().reduce((s, k) => s + (Math.round(+a[k]) || 0), 0); }
  const lab4 = k => MIDL[k] || ALAB(k);
  function defList(p, a) {
    if (a && Array.isArray(a.definedBy) && a.definedBy.length) return a.definedBy.filter(d => d && d.key).map(d => ({ key: d.key, value: Math.round(+d.value || 0) }));
    const f = a && famOf(a.fam);
    if (!f || !f.keys.length || !p) return [];
    return f.keys.map(k => ({ key: k, value: av(p, k) })).sort((x, y) => y.value - x.value);
  }
  function nextOf(p, a) {
    if (!a || !a.tier) return null;
    const n = a.next;
    if (n === null) return a.tier < 3 && a.definedBy ? { none: true } : null;   // v4 sim: null below elite = out of this body's reach
    const cv = k => p && attrsOf(p)[k] != null ? av(p, k) : null;
    if (n && typeof n === 'object' && n.key) {
      const v = Math.round(+n.value || 0);
      const needs = (Array.isArray(n.needs) ? n.needs : []).filter(x => x && x.key).map(x => ({ key: x.key, value: Math.round(+x.value || 0) }));
      return v ? { tier: clamp(Math.round(+n.tier || a.tier + 1), 2, 3), key: n.key, value: v, cur: cv(n.key), needs: needs.length > 1 ? needs : null, capped: !!n.capped } : null;
    }
    if (a.tier >= 3) return null;
    const d = defList(p, a); if (!d.length) return null;
    const w = d.slice().sort((x, y) => x.value - y.value)[0];
    return { tier: a.tier + 1, key: w.key, value: a.tier === 1 ? archT('full') : archT('elite'), cur: w.value };
  }
  // "Defined by: Layup 75" + "Next: Elite at Layup 88"
  function archFacts(p, a, opt) {
    opt = opt || {};
    if (!a || !a.name) return '';
    const d = defList(p, a), n = nextOf(p, a);
    if (!d.length && !n) return '';
    const f = famOf(a.fam), full = (f && f.full) || a.base || 'Full name';
    const chip = x => `<span class="afx-k">${ico(x.key, 'sm')}<span data-s="${esc(SHORT[x.key] || lab4(x.key))}">${esc(opt.short ? (SHORT[x.key] || lab4(x.key)) : lab4(x.key))}</span><b style="color:${statColor(x.value)}">${x.value}</b></span>`;
    let next = '';
    if (n && n.none) next = `<div class="afx-next top"><small>NEXT</small><span class="afx-nt">The next tier is beyond this body's caps.</span></div>`;
    else if (n) {
      const pct = n.cur != null ? clamp(n.cur / n.value, 0, 1) * 100 : 0;
      const same = n.needs && n.needs.every(x => x.value === n.needs[0].value);
      const what = !n.needs ? `${esc(lab4(n.key))} <b class="v">${n.value}</b>`
        : n.needs.length > 3 && same ? `<b class="v">${n.needs[0].value}</b> in ${n.needs.length} skills`
        : n.needs.slice(0, 4).map(x => `${esc(lab4(x.key))} <b class="v">${x.value}</b>`).join(', ') + (n.needs.length > 4 ? ` +${n.needs.length - 4} more` : '');
      next = `<div class="afx-next"><small>NEXT</small><span class="afx-nt">${n.tier >= 3 ? `<b class="el">${glyph('star', '#ffd23f')}ELITE</b>` : `<b>${esc(full)}</b>`} at ${what}${n.capped ? ` <i class="afx-cap">(${built(p) ? 'not in your build' : `past ${opt.hint || opt.mine ? 'your' : 'their'} body's cap`})</i>` : ''}</span>
        ${n.cur != null ? `<span class="afx-pr"><span class="bar"><i style="width:${pct}%"></i></span><em>${n.cur}<small>/${n.value}</small></em></span>` : ''}</div>`;
    } else if (a.tier >= 3) next = `<div class="afx-next top"><small>NEXT</small><span class="afx-nt">${a.modifier || !opt.hint ? 'Top tier reached.' : 'Top tier. Spike one more skill to 85+ for a hybrid word.'}</span></div>`;
    return `<div class="afx ${opt.cls || ''}">${d.length ? `<div class="afx-def"><small>DEFINED BY</small><span class="afx-ks">${d.slice(0, opt.max || 4).map(chip).join('')}</span></div>` : ''}${next}</div>`;
  }
  function potLine(p, cur, opt) {
    const pot = potOf(p); if (!pot) return '';
    opt = opt || {};
    return `<div class="pot ${opt.cls || ''}">
      <div class="pot-h"><small>${esc(opt.label || 'POTENTIAL')}</small>${glyph('arrowR', '#ffd23f', 'pot-ar')}<b>${esc(pot.name)}</b>${opt.tag && pot.tier ? tierTag(pot, 'sm') : ''}</div>
    </div>`;
  }
  // The PLAYER tab's compact card: when the DEFINED BY chips do not fit on one row, they switch to their short names
  function archFit(root) {
    const ks = $('#arch-card .afx-ks', root), k = ks && ks.firstElementChild;
    if (k && ks.offsetHeight > k.offsetHeight * 1.5) $$('.afx-k > span[data-s]', ks).forEach(e => { e.textContent = e.dataset.s; });
  }
  // "Archetype guide" modal: how it works + every family + the hybrid words
  function openGuide() {
    const F = fams(), P = state && state.player, cur = P ? archOf(P) : null, pot = P ? potOf(P) : null, T_FULL = archT('full'), T_ELITE = archT('elite');
    const M = (Array.isArray((Sim() || {}).ARCH_MODIFIERS) ? Sim().ARCH_MODIFIERS : []).filter(m => m && m.adj);
    const keyIcons = ks => ks.length ? ks.slice(0, 4).map(k => ico(k, 'sm')).join('') : ico('star', 'sm');
    const keyNames = ks => ks.map(k => SHORT[k] || ALAB(k)).join(' · ');
    const ex = F.find(f => f.id === 'bucket') || F.find(f => f.basic !== f.full) || { basic: 'Scorer', full: 'Bucket Getter' };
    const exMod = (M.find(m => m.key === 'three') || M[0] || { adj: 'Sharpshooting' }).adj, TM = totalMax();
    const exS = F.find(f => f.id === 'slasher') || { basic: 'Driver', full: 'Rim Slasher' };
    const famRow = f => {
      const isCur = cur && cur.fam === f.id, isPot = pot && pot.fam === f.id;
      return `<div class="gd-fam ${isCur ? 'cur' : ''} ${isPot && !isCur ? 'goal' : ''}"><span class="gd-ic n${Math.min(4, f.keys.length || 1)}">${keyIcons(f.keys)}</span>
        <div class="gd-fm"><div class="gd-nm">${f.basic !== f.full ? `<span class="b1">${esc(f.basic)}</span>${glyph('arrowR', '#9d97c9', 'gd-ar')}` : ''}<b>${esc(f.full)}</b>${isCur ? '<span class="tag teal you">YOU</span>' : ''}${isPot && !isCur ? '<span class="tag gold you">GOAL</span>' : ''}</div>
        <small class="gd-keys">${esc(keyNames(f.keys))}</small>${f.body ? `<span class="gd-body">BODY: ${esc(f.body)}</span>` : ''}</div></div>`;
    };
    // hybrid words, grouped by adjective (one word can come from a skill and from a family)
    const isAttr = k => AK().includes(k) || !!DEF_LABELS[k];
    const MG = [];
    M.forEach(m => { let g = MG.find(x => x.adj === m.adj); if (!g) MG.push(g = { adj: m.adj, keys: [] }); if (!g.keys.includes(m.key)) g.keys.push(m.key); });
    M.forEach(m => { if (m.noun) MG.push({ adj: '… ' + m.noun, keys: [m.key] }); });   // titles that go after the name
    const modChip = g => {
      const k0 = g.keys[0], f0 = isAttr(k0) ? null : famOf(k0), ic = isAttr(k0) ? k0 : (f0 && f0.keys[0]) || 'star';
      const src = g.keys.map(k => isAttr(k) ? (SHORT[k] || ALAB(k)) : ((famOf(k) || {}).full || k)).join(' · ');
      return `<span class="gd-mod">${ico(ic, 'sm')}<b>${esc(g.adj)}</b><small>${esc(src)}</small></span>`;
    };
    modal({ title: 'ARCHETYPE GUIDE', cls: 'guide', buttons: [{ label: 'GOT IT', value: true, cls: 'gold' }],
      html: `<p class="gd-lead">Your archetype is your play style. It comes <b>only from your ratings</b>, so it changes as you grow. OVR doesn't matter.</p>
        <ol class="gd-steps">
          <li><i>1</i><div><h4>FAMILY</h4><p>Your <b>best skills</b> pick your family. 95 Dribbling with 40s everywhere else? You are a handler. Combo families need <b>all</b> of their skills up there.</p></div></li>
          <li><i>2</i><div><h4>TIER</h4><p>The <b>value</b> of those skills picks the tier: below <b>${T_FULL}</b> you go by the basic name, at ${T_FULL} you earn the full name, at <b>${T_ELITE}</b> the ELITE tag. Your other ratings and your OVR never hold you back.</p>
            <div class="gd-chain"><span class="gd-ex t1">${esc(ex.basic)}<span class="tier t1">${TIER_LAB[1]}</span></span>${glyph('arrowR', '#9d97c9', 'gd-ar')}
              <span class="gd-ex t2">${esc(ex.full)}<span class="tier t2">${TIER_LAB[2]}</span></span>${glyph('arrowR', '#9d97c9', 'gd-ar')}
              <span class="gd-ex t3">${esc(ex.full)}<span class="tier t3">${glyph('star', '#14122b')}${TIER_LAB[3]}</span></span></div>
            <p class="gd-eg">${ico('layup', 'sm')} Layup 60 = <b>${esc(exS.basic)}</b> · Layup ${T_FULL} = <b>${esc(exS.full)}</b> · Layup ${T_ELITE} = <b>ELITE</b></p></div></li>
          <li><i>3</i><div><h4>HYBRID</h4><p>Standout extra skills (about 85+), a second play style, or elite play on both ends (Two-Way) add up to two words in front, like <b class="gd-hy">${esc(exMod)} ${esc(ex.full)}</b> or <b class="gd-hy">Two-Way Shot-Creating Corner Sentinel</b>. Big-man skills can come as a title after the name instead: <b class="gd-hy">Corner Sentinel Rim Protector</b>.</p></div></li>
          <li><i>4</i><div><h4>POTENTIAL</h4><p>${built(P) ? 'The archetype of the player you designed in the builder: what you are when every rating has reached its MAX.' : 'Where your current path leads, given your body. Keep feeding the same skills to get there, or change course and your potential follows.'}</p></div></li>
        </ol>
        ${TM ? `<div class="gd-limit">${ico('star', 'sm')}<p><b>ATTRIBUTE LIMIT ${TM}.</b> Your 13 ratings can add up to ${TM} at most, for everyone in the league. To be elite somewhere, you give up something elsewhere.</p></div>` : ''}
        ${F.length ? `<div class="sec">FAMILIES · ${F.length}<span class="r">BASIC ${glyph('arrowR', '#9d97c9')} FULL</span></div><div class="gd-fams">${F.map(famRow).join('')}</div>` : ''}
        ${MG.length ? `<div class="sec">HYBRID WORDS · ${MG.length}</div><p class="gd-sub">Added in front of your name when that skill (or a second family) stands out.</p><div class="gd-mods">${MG.map(modChip).join('')}</div>` : ''}` });
  }
  function ovrOf(p) { if (!p) return 0; if (p.ovr != null && !p.isMe) return Math.round(p.ovr); const o = simQ('ovr', p); return o != null ? Math.round(o) : Math.round(p.ovr || 0); }
  const ht = i => { i = Math.round(+i || 0); return i ? `${Math.floor(i / 12)}'${i % 12}"` : '-'; };
  const build = w => w >= 276 ? 'HEAVY' : w >= 246 ? 'BIG' : w >= 216 ? 'SOLID' : w >= 186 ? 'ATHLETIC' : 'SLIM';
  // v11.11 (Shine): body type + Speed and Strength, worked out from height, weight and build (HR.Sim.physicals)
  const BODY_TYPES = ['lean', 'athletic', 'stocky', 'heavy'];
  const BODY_LAB = { lean: 'LEAN', athletic: 'BALANCED', stocky: 'STOCKY', heavy: 'HEAVY' };
  const physOf = (look, attrs, pos, ath) => simQ('physicals', look || {}, attrs || {}, pos, ath) || { build: 'athletic', speed: 70, strength: 60 };
  // v107 (Shine): Athleticism, IQ and Build (tools.js): a pro's speed carries his Athleticism, and his card says what each does
  const TLS = () => window.HR.Tools, athOff = x => { try { return x && !x.isMe && x.attrs && TLS() ? TLS().off(x).ath : 0; } catch (e) { return 0; } };
  const toolRows = x => { try { return Sim().toolsView(state, x) || []; } catch (e) { return []; } };
  const toolsBlock = x => { const R = toolRows(x); return R.length ? `<div class="sec tl-sec">ATHLETICISM, IQ AND BUILD<button class="btn qbtn" data-act="tlInfo" aria-label="What these do">?</button></div>${window.HR.CollegeUI.toolsHTML(R, true)}` : ''; };
  // v138 (Shine): Intangibles, the rating a player earns in games (impact.js), and what is behind it
  const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  const toYou = s => s.replace(/\bhis\b/g, 'your').replace(/\bhe plays\b/g, 'you play').replace(/\bhim\b/g, 'you').replace(/\bhe\b/g, 'you');
  function intBlock(id) {
    const I = simQ('intangibles', state, id); if (!I) return '';
    const col = statColor(I.v), d = I.bonus;
    const row = r => { const w = clamp(Math.abs(r.v) / r.max, 0, 1) * 50, c = r.v > 0 ? 'up' : r.v < 0 ? 'dn' : '';
      return `<div class="itg-r"><span>${esc(r.name)}</span><i class="itg-b"><u class="${c}" style="${r.v < 0 ? 'right' : 'left'}:50%;width:${w}%"></u></i><b class="${c}">${sgn(r.v)}</b><small>${esc(r.say)}</small></div>`; };
    const h = `<div class="itg"><div class="itg-h"><div class="itg-v" style="--c:${col}"><b>${I.v}</b></div>
        <div class="itg-t"><small>INTANGIBLES</small><b>${esc(I.word)}</b><p>${d ? `Ratings ${I.skill}, Intangibles <em class="${d > 0 ? 'up' : 'dn'}">${sgn(d)}</em>, overall <em>${I.ovr}</em>` : `Overall ${I.ovr}, straight from his ratings`}</p></div>
        <button class="btn qbtn" data-act="itgInfo" aria-label="What are Intangibles?">?</button></div>
      ${I.played ? `<div class="itg-rs">${I.rows.map(row).join('')}</div>${I.early ? '<p class="itg-n">Early in the season. This moves more as he plays.</p>' : ''}` : '<p class="itg-n">No games yet this season. This is what he carried over from the last one.</p>'}</div>`;
    return id === 'me' ? toYou(h) : h;
  }
  function openIntInfo() {
    modal({ title: 'INTANGIBLES', cls: 'om', buttons: [{ label: 'GOT IT', value: true, cls: 'gold' }],
      html: `<div class="ti-list">
        <div class="ti"><b>WHAT IT IS</b><p>What a player does for his team, on a 25-99 scale. 70 means he plays exactly like his ratings say. Every 5 points above or below is worth 1 overall.</p></div>
        <div class="ti"><b>PRODUCTION</b><p>His stats next to what players with the same ratings and role put up.</p></div>
        <div class="ti"><b>WINNING</b><p>His team's record when he plays, and how much of the team's production is his. The best player on a top seed gets the most. A bench player gets a little.</p></div>
        <div class="ti"><b>PLUS-MINUS</b><p>How the score moves while he is on the floor.</p></div>
        <div class="ti"><b>CONSISTENCY</b><p>Steady every night, or great one night and gone the next.</p></div></div>
        <p class="dim sm">It changes after every game, slowly at first, and playoff games count more. Coaches and GMs look at the same things: a player who produces and wins is worth more to them than one with the same ratings who does not.</p>
        <p class="dim sm">It does not make anybody shoot or defend better. Your 13 ratings still decide that.</p>` });
  }
  function openToolsInfo() {
    modal({ title: 'ATHLETICISM, IQ AND BUILD', cls: 'om', buttons: [{ label: 'GOT IT', value: true, cls: 'gold' }],
      html: `<div class="ti-list">${TLS().INFO.map(t => `<div class="ti"><b>${esc(t.label.toUpperCase())}</b><p>${esc(t.d)}</p><p class="dim sm">Tied to ${esc(t.runs)}. These grow more, and drop slower, when it is high.</p></div>`).join('')}
        <p class="dim sm">Scale 25-99. The league averages about 58 in each. College players only show the grade.</p></div>` });
  }
  const physRow = (ph, cls) => `<div class="phys ${cls || ''}"><span class="tag build">${BODY_LAB[ph.build] || 'BALANCED'}</span>${[['SPEED', ph.speed, '#5ee08a'], ['STRENGTH', ph.strength, '#ff8a4e']].map(([l, v, c]) => `<span class="ph-st" style="--c:${c}"><small>${l}</small><span class="bar"><i style="width:${v}%;--c:${statColor(v)}"></i></span><b style="color:${statColor(v)}">${v}</b></span>`).join('')}</div>`;
  const H_MIN = 68, H_MAX = 88, W_MIN = 160, W_MAX = 300;
  // contract v5: wingspan. look.wingspanIn may be missing anywhere (old saves, stubs) -> heightIn + 4. Never throws.
  const WS_LO = -2, WS_HI = 10, WS_MIN = 66, WS_MAX = 98, WS_DEF = 4;
  const wsRange = h => { h = Math.round(+h || 78); return [Math.max(WS_MIN, h + WS_LO), Math.min(WS_MAX, h + WS_HI)]; };
  function wsOf(look) {
    look = look || {}; const h = Math.round(+look.heightIn || 0), w = Math.round(+look.wingspanIn);
    return isFinite(w) && w > 0 ? w : h ? h + WS_DEF : 0;
  }
  const apeOf = look => { const h = Math.round(+(look && look.heightIn) || 0), w = wsOf(look); return h && w ? w - h : WS_DEF; };
  const apeTxt = a => (a < 0 ? '-' : '+') + Math.abs(Math.round(a));
  const apeWord = a => a >= 9 ? 'PTERODACTYL' : a >= 6 ? 'LONG' : a >= 2 ? 'AVERAGE' : 'SHORT';

  // ------------------------------------------------------------------ pixel images
  const urlCache = new Map();
  function mkCanvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; }
  function toImg(key, make, fallback) {
    if (urlCache.has(key)) return urlCache.get(key);
    let r = { u: '', w: 16, h: 16 };
    const take = c => ({ u: c.toDataURL(), w: c.width, h: c.height });
    try { r = take(make() || fallback()); } catch (e) { try { r = take(fallback()); } catch (e2) { /* leave blank */ } }
    if (urlCache.size > 600) urlCache.clear();
    urlCache.set(key, r);
    return r;
  }
  const toURL = (key, make, fallback) => toImg(key, make, fallback).u;
  const ICON_COL = { coin: '#ffd23f', energy: '#2ec4b6', star: '#ffd23f', xp: '#b48cff', trophy: '#ffd23f', play: '#ff5a4e', lock: '#9d97c9', check: '#2ec4b6', up: '#2ec4b6' };
  const fbIcon = name => mkCanvas(16, 16, g => { g.fillStyle = '#0a0918'; g.fillRect(3, 3, 10, 10); g.fillStyle = ICON_COL[name] || '#ff5a4e'; g.fillRect(4, 4, 8, 8); g.fillStyle = '#fff'; g.fillRect(5, 5, 2, 2); });
  const iconURL = name => toURL('i:' + name, () => sprite('icon', name), () => fbIcon(name));
  const ico = (name, cls) => `<img class="ico ${cls || ''}" src="${iconURL(name)}" alt="">`;
  function logoURL(t) {
    if (!t) return '';
    return toURL('l:' + t.id + t.abbr + t.primary, () => sprite('logo', t), () => mkCanvas(32, 32, g => {
      g.fillStyle = '#0a0918'; g.fillRect(3, 2, 26, 28); g.fillStyle = t.primary || '#ff5a4e'; g.fillRect(5, 4, 22, 22);
      g.fillStyle = t.secondary || '#fff'; g.fillRect(5, 12, 22, 5); g.fillStyle = t.primary || '#ff5a4e'; g.fillRect(9, 26, 14, 2);
    }));
  }
  const logo = (t, cls) => `<img class="logo ${cls || ''}" src="${logoURL(t)}" alt="">`;
  const SKIN_FB = ['#f6d2b4', '#e8b48f', '#c98d63', '#a46a43', '#7a4a2c', '#4f2f1c'];
  function portraitURL(look, kit) {
    look = look || {}; kit = kit || kitOf(null, 0);
    return toURL('p:' + JSON.stringify([look, kit]), () => sprite('portrait', look, kit), () => mkCanvas(40, 40, g => {
      const skins = spr('SKINS', SKIN_FB);
      g.fillStyle = kit.primary; g.fillRect(5, 28, 30, 12); g.fillStyle = '#111'; g.fillRect(11, 6, 18, 22); g.fillStyle = skins[look.skin] || skins[0]; g.fillRect(12, 7, 16, 20);
      g.fillStyle = look.hairColor || '#1a1a1a'; if (look.hair !== 'bald') g.fillRect(11, 4, 18, 6);
      g.fillStyle = '#0a0918'; g.fillRect(16, 15, 2, 2); g.fillRect(22, 15, 2, 2);
    }));
  }
  const pfImg = (look, kit, cls) => `<img class="pf ${cls || ''}" src="${portraitURL(look, kit)}" alt="">`;
  // full-body sprite at a fixed pixel scale, so taller players render taller
  function bodyImg(look, kit, scale, kind) {
    const r = toImg('b:' + (kind || 'p') + JSON.stringify([look, kit]), () => kind ? sprite('figure', kind, look) : sprite('player', look, kit, 'idle', 0), () => {
      const h = clamp(((look && look.heightIn) || 78) - 10, 58, 78);
      return mkCanvas(36, h, g => { g.fillStyle = '#111'; g.fillRect(11, 0, 14, h); g.fillStyle = kind ? '#2a2a3a' : kit.primary; g.fillRect(12, 16, 12, h - 30); g.fillStyle = spr('SKINS', SKIN_FB)[(look && look.skin) || 0]; g.fillRect(12, 1, 12, 14); });
    });
    return `<img class="body" src="${r.u}" style="width:${r.w * scale}px;height:${r.h * scale}px" alt="">`;
  }
  // tiny bitmaps for UI glyphs the sprite set does not cover
  const BMP = {
    sound: ['.....#......', '....##...#..', '...###....#.', '######..#..#', '######...#.#', '######...#.#', '######..#..#', '...###....#.', '....##...#..', '.....#......'],
    mute: ['.....#......', '....##......', '...###......', '######.#...#', '######..#.#.', '######...#..', '######..#.#.', '...###.#...#', '....##......', '.....#......'],
    skip: ['#...#...#.', '##..##..#.', '###.###.#.', '########.#', '########.#', '###.###.#.', '##..##..#.', '#...#...#.'],
    dice: ['.########.', '#........#', '#.##..##.#', '#.##..##.#', '#........#', '#........#', '#.##..##.#', '#.##..##.#', '#........#', '.########.'],
    arrowL: ['....##', '...###', '..###.', '.###..', '###...', '###...', '.###..', '..###.', '...###', '....##'],
    arrowR: ['##....', '###...', '.###..', '..###.', '...###', '...###', '..###.', '.###..', '###...', '##....'],
    star: ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'],
    crown: ['#...#...#', '##.###.##', '#########', '#########', '.#######.', '.........', '.#######.'],
    whistle: ['..#######', '.#.......', '#..####..', '#.#....#.', '#.#....#.', '#..####..', '.#.......', '..##.....'],
  };
  function bmp(name, color) {
    return toURL('g:' + name + color, () => {
      const rows = BMP[name], h = rows.length, w = rows[0].length;
      return mkCanvas(w, h, g => { g.fillStyle = color; rows.forEach((r, y) => { for (let x = 0; x < w; x++) if (r[x] === '#') g.fillRect(x, y, 1, 1); }); });
    }, () => fbIcon(''));
  }
  const ballURL = () => toURL('ball', () => sprite('ball'), () => mkCanvas(10, 10, g => { g.fillStyle = '#111'; g.fillRect(1, 1, 8, 8); g.fillStyle = '#d9893b'; g.fillRect(2, 2, 6, 6); }));
  const glyph = (name, color, cls) => `<img class="ico glyph ${cls || ''}" src="${bmp(name, color || '#f4f1ff')}" alt="">`;
  const Cg = () => (window.HR && window.HR.CollegeUI) || null;   // v103: the college section
  const starB = () => `<img class="bdg star" src="${bmp('star', '#ffd23f')}" alt="star" title="Team star">`;
  const crownB = () => `<img class="bdg crown" src="${bmp('crown', '#ffd23f')}" alt="superstar" title="Superstar">`;

  // ------------------------------------------------------------------ helpers: colours, formatting
  function onColor(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#f4f1ff';
    const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#14122b' : '#f4f1ff';
  }
  const teamName = t => t ? `${t.city} ${t.name}` : '';
  const kitOf = (t, number) => ({ primary: (t && t.primary) || '#ff5a4e', secondary: (t && t.secondary) || '#f4f1ff', number: number == null ? 0 : number });
  const myTeam = () => sim('myTeam', state);
  const meTid = () => (state && state.player && !state.commish) ? state.player.teamId : '-';   // v66: a commissioner league has no team of yours
  const myKit = () => kitOf(myTeam(), state.player.number);
  // v40 (Shine): in the offseason (the office) you're in your street clothes from Maison Élan, with your jewelry
  const offLook = () => state.phase === 'offseason' && window.HR.Designer ? window.HR.Designer.street(state.player.look) : state.player.look;
  const sceneOpts = () => ({ look: offLook(), kit: myKit(), team: myTeam() });
  const money = n => '$' + Math.round(+n || 0).toLocaleString('en-US'); // v35: dollars
  // v35 (Shine): dollars, payday, the bank and the agency (money.js). What you know about your own contract comes from
  // Mn().know*: a range with no agent, the agent's safe bet and ceiling, or the exact number with a 10/10 Contracts agent.
  const Mn = () => window.HR && window.HR.Money;
  const usd = n => Mn() ? Mn().usd(n) : money(n);
  const usdS = n => Mn() ? Mn().usdShort(n) : money(n);
  const myCash = () => { const M = Mn(); if (M && state) M.ensure(state); return (state && state.player && state.player.cash) || 0; };
  const kMine = () => { const M = Mn(); return M && state ? M.knowMine(state) : null; };
  const kOffer = o => { const M = Mn(); return M ? M.know(state, o.amt, M.offerKey(state, o)) : { exact: true, amt: (o.amt || 0) * 1000 }; };
  const kExt = e => { const M = Mn(); return M ? M.know(state, e.amt, 'ext:' + ((e.team && e.team.id) || '') + ':' + state.season + ':' + e.yrs) : { exact: true, amt: (e.amt || 0) * 1000 }; };
  const kShort = k => { const M = Mn(); return M && k ? M.short(k) : ''; };
  // the big per-season number of a contract you are looking at, as HTML
  const kBig = k => !k ? '' : k.exact ? esc(usdS(k.amt)) : k.lo != null ? `${esc(usdS(k.lo))}–${esc(usdS(k.hi))}` : `~${esc(usdS(k.est))}<i class="k-cap">≤ ${esc(usdS(k.ceil))}</i>`;
  const kTot = (k, n) => { const M = Mn(); return M && k ? M.short(M.times(k, n)) : ''; };
  const kTake = (o, mv) => { const M = Mn(); return M ? M.take(state, o.amt, mv, M.offerKey(state, o)) : null; };
  const agentNow = () => { const M = Mn(); return M && state ? M.agentOf(state) : null; };
  const statColor = v => v >= 85 ? '#ffd23f' : v >= 70 ? '#2ec4b6' : v >= 50 ? '#d9893b' : '#ff5a4e';
  const gradeColor = g => /^A/.test(g) ? '#ffd23f' : /^B/.test(g) ? '#2ec4b6' : /^C/.test(g) ? '#d9893b' : '#ff5a4e';
  function records() {
    const map = {};
    try { (sim('standings', state) || []).forEach((r, i) => { if (r && r.team) map[r.team.id] = { w: r.w, l: r.l, rank: i + 1 }; }); } catch (e) { /* ignore */ }
    return map;
  }
  const rec = (map, t) => { const r = t && map[t.id]; return r ? `${r.w}-${r.l}` : '0-0'; };
  const teamById = id => {
    if (id && typeof id === 'object') return id;
    return simQ('team', state, id) || ((state && state.league && state.league.teams) || []).find(t => String(t.id) === String(id));
  };

  // ------------------------------------------------------------------ people (roster players, you, coaches)
  // registry for tappable players (data-arg = key)
  let REG = new Map(), regN = 0;
  function reg(entry) { const k = 'p' + (++regN); REG.set(k, entry); if (REG.size > 800) { const first = REG.keys().next().value; REG.delete(first); } return k; }
  // fills gaps so every person row has the same shape
  function person(p, team) {
    p = p || {};
    const me = !!p.isMe, P = state && state.player;
    const base = me && P ? Object.assign({ name: P.name, pos: P.position, number: P.number, look: P.look, attrs: P.attrs || P.stats, age: P.age, position: P.position }, p) : p;
    if (me && P) { base.attrs = base.attrs || P.attrs || P.stats; base.look = base.look || P.look; base.archetype = P.archetype || base.archetype; base.potential = P.potential || base.potential; }
    const look = base.look || {}, nick = base.nickname || '';
    return { raw: base, team, isMe: me, name: base.name || [base.first, base.last].filter(Boolean).join(' ') || 'Player', first: base.first, last: base.last, nick,
      pos: base.pos || base.position || '', number: base.number != null ? base.number : '', age: base.age, look, attrs: attrsOf(base),
      ovr: ovrOf(base), arch: archOf(base), star: !!base.star, superstar: !!base.superstar,
      nickWhy: base.nickWhy || (nick ? simQ('nickWhy', base, me) : '') || '', legend: !!base.legendOf,
      as: +(me ? base.asAll : base.as) || 0, rings: +(me ? base.ringsAll : base.rings) || 0, yrs: +base.yrs || 0 };
  }
  // contract v7: honours strip (All-Star picks, titles, seasons with the team)
  function honorsHTML(x, team) {
    const bits = [];
    if (x.as) bits.push(`<span class="hn as">${glyph('star', '#ffd23f')}<b>${x.as}×</b> ALL-STAR</span>`);
    if (x.rings) bits.push(`<span class="hn rg">${ico('trophy', 'sm')}<b>${x.rings}×</b> CHAMP</span>`);
    { const w = x.isMe ? { mvp: 0 } : Object.assign({}, x.raw); if (x.isMe) (state.player.career.seasons || []).forEach(e => (e.awards || []).forEach(a => { const k = { MVP: 'mvp', 'Finals MVP': 'fmvp', 'Rookie of the Year': 'roy', 'Defensive Player of the Year': 'dpoy', 'Most Improved Player': 'mip', 'Sixth Man of the Year': 'smoy' }[a]; if (k) w[k] = (w[k] || 0) + 1; }));   // v159
      [['mvp', 'MVP'], ['fmvp', 'FINALS MVP'], ['dpoy', 'DPOY'], ['smoy', '6TH MAN'], ['roy', 'ROOKIE OF THE YEAR'], ['mip', 'MOST IMPROVED']].forEach(([k, lab]) => { if (w[k]) bits.push(`<span class="hn as"><b>${w[k]}×</b> ${lab}</span>`); }); }
    if (x.yrs) bits.push(`<span class="hn yr"><b>${x.yrs}</b> ${x.yrs === 1 ? 'SEASON' : 'SEASONS'}${team ? ' W/ ' + esc(team.abbr) : ''}</span>`);
    return bits.length ? `<div class="honors">${bits.join('')}</div>` : '';
  }
  const legendTag = () => `<span class="tag legend">${glyph('crown', '#14122b')}FRANCHISE LEGEND</span>`;
  function rosterOf(teamId) {
    let list = simQ('teamRoster', state, teamId);
    if (!Array.isArray(list)) { const t = teamById(teamId); list = (t && Array.isArray(t.roster)) ? t.roster.slice() : []; }
    return list;
  }
  function badges(x) { return (x.superstar ? crownB() : x.star ? starB() : '') + (x.legend ? '<span class="tag lg-mini">LEGEND</span>' : '') + (x.isMe ? '<span class="tag you">YOU</span>' : ''); }
  const ovrBox = (o, cls, lab) => `<div class="ovrb ${cls || ''}" style="--oc:${o === '–' ? 'var(--dim)' : statColor(o)}"><b>${o}</b><small>${lab || 'OVR'}</small></div>`;
  // v143 (Shine): the best players by MVP rating (Sim.mvpBoard), with the overall next to it
  const mvpHead = t => `<div class="mv-h"><div class="sec">${t}</div><button class="btn qbtn" data-act="mvpInfo" aria-label="What is the MVP rating?">?</button></div>`;
  function openMvpInfo() {
    modal({ title: 'MVP RATING', cls: 'om', buttons: [{ label: 'GOT IT', value: true, cls: 'gold' }],
      html: `<div class="ti-list">
        <div class="ti"><b>WHAT IT IS</b><p>The number the MVP vote goes by: 50% his stats, 30% his team's wins, 10% his plus-minus and 10% his defense. The best players are listed from the highest to the lowest.</p></div>
        <div class="ti"><b>PLUS-MINUS</b><p>How his team does on the scoreboard while he is on the floor. Getting outscored with him out there costs him.</p></div>
        <div class="ti"><b>DEFENSE</b><p>How hard he is to score on, inside and outside, over the minutes he plays. Steals and blocks are already in his stats. A below average defender loses points here.</p></div>
        <div class="ti"><b>GAMES MISSED</b><p>A player who has missed a lot of games gets less of it.</p></div>
        <div class="ti"><b>EARLY IN A SEASON</b><p>For the first 15 games, last season fills in. A player without one starts from his ratings.</p></div>
        <div class="ti"><b>THE TROPHY</b><p>The MVP also has to play for a top six team in his conference, so number 1 here doesn't always win it.</p></div></div>` });
  }
  // one tappable row for a roster/leaders list
  // o (v141, the commissioner's PLAYERS list): `box` { v, lab } puts another rating in the box, and his overall goes in the text line;
  // `from` says where a man without a team is; `also` [[label, v]] (v172) the ratings the list is filtered by; `mvp` (a row of Sim.mvpBoard) puts his MVP rating under his overall, and what it comes from in the text
  function personRow(p, team, lead, role, o = {}) {
    const x = person(p, team), key = reg({ p, team }), kit = kitOf(team, x.number);
    const dc = isCm() && !x.isMe && !x.raw.hof ? simQ('declineAge', state, x.raw) : null;   // v88 the commissioner sees when everybody's prime ends
    const M = o.mvp;
    const sub = M ? [x.pos].concat(M.a ? [f1(M.a.pts) + ' PPG', M.w + '-' + M.l] : ['Age ' + x.age, 'No games yet']).join(' · ') : o.box ? [x.pos, 'Age ' + x.age, x.ovr + ' OVR'].join(' · ') : dc ? [x.pos, 'Age ' + x.age, dc.on ? 'Regressing' : 'Regr. ' + dc.at].join(' · ') : [x.pos, ht(x.look.heightIn), x.look.weightLb ? x.look.weightLb + ' lb' : '', x.look.heightIn && lead == null ? 'ws ' + ht(wsOf(x.look)) : ''].filter(Boolean).join(' · ');
    return `<button class="prow ${x.superstar ? 'sup' : ''} ${x.star ? 'st' : ''} ${x.isMe ? 'me' : ''}" data-act="pcard" data-arg="${key}">
      ${lead != null ? `<span class="pr-rank">${lead}</span>` : `<span class="pr-num" style="background:${kit.primary};color:${onColor(kit.primary)}">${esc(x.number)}</span>`}
      ${pfImg(x.look, kit, 'sm')}
      <span class="pr-mid"><span class="pr-name"><b>${esc(x.name)}</b>${badges(x)}</span>
        ${x.nick ? `<span class="pr-nick ${x.legend ? 'lg' : ''}">“${esc(x.nick)}”</span>` : ''}
        <span class="pr-sub">${lead != null && team ? `<img class="logo xs" src="${logoURL(team)}" alt="">${esc(team.abbr)} · ` : o.from ? esc(o.from) + ' · ' : ''}${esc(sub)}</span>
        <span class="pr-arch t${x.arch.tier || 0}">${tierMark(x.arch)}<span>${esc(x.arch.name)}</span></span>
        ${o.also && o.also.length ? `<span class="pr-also">${o.also.map(([l, v]) => `<span>${esc(l)} <b style="color:${statColor(v)}">${v}</b></span>`).join('')}</span>` : ''}
        ${role ? `<span class="pr-role r-${esc(role.role)}">${esc(role.label)}</span>` : ''}</span>
      ${M ? `<span class="pr-mvp">${ovrBox(x.ovr)}<span><small>MVP</small><b>${M.v.toFixed(1)}</b></span></span>` : o.box ? ovrBox(o.box.v == null ? '–' : o.box.v, 'rtv', o.box.lab) : ovrBox(x.ovr)}</button>`;
  }
  function attrBars(x, compact) {
    const G = AGROUPS();
    return Object.keys(G).map(g => `<div class="ab-grp" style="--gc:${GCOL[g] || '#9d97c9'}"><div class="ab-gh">${ico(GICON[g] || G[g][0], 'sm')}<span>${esc(g.toUpperCase())}</span></div>
      ${G[g].map(k => { const v = Math.round(+x.attrs[k] || 0); return `<div class="ab-row"><span class="ab-l">${esc(compact ? SHORT[k] || ALAB(k) : MIDL[k] || ALAB(k))}</span><span class="bar"><i style="width:${v}%;--c:${statColor(v)}"></i></span><b style="color:${statColor(v)}">${v}</b></div>`; }).join('')}</div>`).join('')
      + (x.look ? (() => { const ph = physOf(x.look, x.attrs, x.pos, athOff(x.raw)); return `<div class="ab-grp" style="--gc:#5ee08a"><div class="ab-gh">${ico('dunk', 'sm')}<span>PHYSICAL · ${BODY_LAB[ph.build]}</span></div>
      ${[['Speed', ph.speed], ['Strength', ph.strength]].map(([l, v]) => `<div class="ab-row"><span class="ab-l">${l}</span><span class="bar"><i style="width:${v}%;--c:${statColor(v)}"></i></span><b style="color:${statColor(v)}">${v}</b></div>`).join('')}</div>`; })() : '');
  }
  // ---------------------------------------------------------------- v26 tendencies (Shine): what a player likes to do
  const TND = () => (window.HR && window.HR.Tend) || null;
  const tnCol = v => v >= 75 ? '#ffd23f' : v >= 50 ? '#2ec4b6' : v >= 25 ? '#8f88c9' : '#5d578f';
  function tendOf(raw) { const T = TND(); try { return T ? T.of(raw) : null; } catch (e) { return null; } }
  function tendRow(K, v, set) {
    const mark = set ? '<i class="tn-set" title="Set by you"></i>' : '';
    if (K.kind === 'slider') return `<div class="tn-row sl"><span class="tn-l">${esc(K.label)}${mark}</span><span class="tn-sl"><em class="${v < 42 ? 'on' : ''}">${esc(K.lo)}</em>
      <span class="tn-track"><u></u><i style="left:${clamp(v, 2, 98)}%"></i></span><em class="${v > 58 ? 'on' : ''}">${esc(K.hi)}</em></span></div>`;
    return `<div class="tn-row"><span class="tn-l">${esc(K.label)}${mark}</span><span class="bar"><i style="width:${Math.max(2, v)}%;--c:${tnCol(v)}"></i></span><b style="color:${tnCol(v)}">${v}</b></div>`;
  }
  function tendGroups(t, ov) {
    const T = TND();
    return T.GROUPS.map(([g, lab]) => `<div class="tn-grp"><div class="tn-gh">${esc(lab)}</div>${T.KEYS.filter(K => K.g === g).map(K => tendRow(K, t[K.id], ov && ov[K.id] != null)).join('')}</div>`).join('');
  }
  function tendSays(t) { const T = TND(), w = T ? T.describe(t) : []; return w.length ? `<div class="tn-says">${w.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''; }
  // the card's TENDENCIES drop-down (open = start opened)
  function tendHTML(raw, mine, open) {
    const T = TND(), t = tendOf(raw); if (!T || !t) return '';
    const ov = mine && state && state.player ? state.player.tendOv : null;
    return `<details class="st-drop tnd" ${open ? 'open' : ''}><summary><span>TENDENCIES</span><small>${mine && ov ? 'CUSTOM' : 'WHAT HE LIKES TO DO'}</small><i class="chev"></i></summary>
      <div class="tn-body">${tendSays(t)}${tendGroups(t, ov)}
      <p class="st-hint">Tendencies lean his choices, they never make them: the defence still decides what is there.</p>
      ${mine ? `<button class="btn wide teal tn-edit" data-act="tndEdit">SET MY TENDENCIES</button>` : ''}</div></details>`;
  }
  // your PLAYER tab: the same read-out, plus the editor
  function myTendCard() {
    const T = TND(); if (!T || !state || !state.player) return '';
    const me = rosterOf(state.player.teamId).find(x => x && x.isMe); if (!me) return '';
    const t = tendOf(person(me).raw), ov = state.player.tendOv || null; if (!t) return '';
    return `<div class="card tn-card"><div class="ar-top"><small>YOUR TENDENCIES</small>${ov ? '<span class="tag teal">CUSTOM</span>' : '<span class="tag">FROM YOUR GAME</span>'}</div>
      <p class="dim sm">How the game plays you when your thumb isn't on it: off the ball, on defense, and when you sim. They follow your ratings unless you set them.</p>
      ${tendSays(t)}
      <details class="st-drop tnd"><summary><span>ALL ${T.KEYS.length}</span><small>${ov ? Object.keys(ov).length + ' SET BY YOU' : ''}</small><i class="chev"></i></summary><div class="tn-body">${tendGroups(t, ov)}</div></details>
      <button class="btn wide teal tn-edit" data-act="tndEdit">SET MY TENDENCIES</button></div>`;
  }
  // ---------------------------------------------------------------- v119 badges and the Clutch Gene (badges.js)
  const BDG = () => window.HR.Badges || null;
  const bdList = raw => { try { return BDG() ? BDG().list(raw) : []; } catch (e) { return []; } };
  const bdChip = x => `<span class="bd t${x.b.gene ? 'g' : x.tier}" style="--c:${x.T.c}">${BDG().svg(x.id, x.tier)}<span><b>${esc(x.b.name)}</b><small>${esc(x.b.gene ? 'Born with it' : x.T.n)}</small></span></span>`;
  // anybody's: what he has. Tap for what each one does
  let bdWho = null;
  function badgesHTML(raw, name) {
    const L = bdList(raw); if (!BDG()) return '';
    bdWho = { raw, name };
    return `<div class="sec bd-sec">BADGES${L.length ? ' · ' + L.length : ''}<button class="btn qbtn" data-act="bdInfo" data-arg="who" aria-label="What the badges do">?</button></div>
      ${L.length ? `<button class="bds" data-act="bdInfo" data-arg="who">${L.map(bdChip).join('')}</button>` : '<p class="dim bd-none">No badges yet. They come with his ratings.</p>'}`;
  }
  const myBdRaw = () => { const P = state.player; return { id: 'me', isMe: true, name: P.name, attrs: P.attrs, gene: !!P.gene }; };
  // yours, on the PLAYER tab: what you have, and the ones you are closest to
  function badgeCard() {
    const B = BDG(); if (!B || !state || !state.player) return '';
    const raw = myBdRaw(), L = bdList(raw), P = state.player, near = B.LIST.map(b => ({ b, n: B.next(raw, b.id) })).filter(x => x.n && x.n.need <= 12).sort((x, y) => x.n.need - y.n.need).slice(0, 3);
    return `<div class="card bd-card"><div class="sec bd-sec">YOUR BADGES${L.length ? ' · ' + L.length : ''}<button class="btn qbtn" data-act="bdInfo" data-arg="me" aria-label="What the badges do">?</button></div>
      ${L.length ? `<div class="bds">${L.map(x => x.b.gene ? bdChip(x).replace('Born with it', 'Proven') : bdChip(x)).join('')}</div>` : '<p class="dim">No badges yet. Raise the ratings behind one and it is yours.</p>'}
      ${near.length ? `<div class="bd-near"><small class="bd-nh">Closest</small>${near.map(({ b, n }) => bdNext(b, n)).join('')}</div>` : ''}
      ${P.gene ? '' : bdProof(P.clu)}
      <button class="btn wide teal" data-act="bdInfo" data-arg="me">ALL BADGES</button></div>`;
  }
  const bdFrom = b => Object.keys(b.from).sort((x, y) => b.from[y] - b.from[x]).map(k => ALAB(k)).join(', ');
  const bdNext = (b, n) => `<div class="bd-nx" style="--c:${BDG().TIERS[n.tier].c}">${BDG().svg(b.id, n.tier)}<div><p><b>${esc(b.name)}</b> ${esc(BDG().TIERS[n.tier].n)}: ${n.need} more</p><span class="bar"><i style="width:${clamp((n.at - n.from) / Math.max(1, n.to - n.from) * 100, 3, 97)}%"></i></span><small>${esc(bdFrom(b))}</small></div></div>`;
  function bdProof(c) {
    const r = BDG().geneProof(c);
    return `<div class="bd-nx" style="--c:${BDG().GENE.c}">${BDG().svg('gene', 0)}<div><p><b>Clutch Gene</b> not proven yet</p><small>${r.gw} of ${r.needGw} game-winners, or ${r.mk} of ${r.needMk} clutch baskets on ${Math.round(r.needPct * 100)}% shooting${r.n ? ` (you are at ${Math.round(r.pct * 100)}%)` : ''}</small></div></div>`;
  }
  function openBadges(who) {
    const B = BDG(); if (!B) return;
    const mine = who === 'me' || !bdWho, raw = mine ? myBdRaw() : bdWho.raw, me = mine || raw.isMe, have = B.of(raw);
    const row = b => {
      const t = have[b.id] || 0, T = t ? B.tierOf(b, t) : null, n = me ? B.next(raw, b.id) : null;
      return `<div class="bd-row ${t ? 'on' : ''}" style="--c:${T ? T.c : 'var(--line)'}">${B.svg(b.id, t, 44)}<div><b>${esc(b.name)}</b>${T ? `<em>${esc(b.gene ? (me ? 'Proven' : 'Born with it') : T.n)}</em>` : ''}<p>${esc(b.d)}</p>
        ${b.gene ? '' : `<small>From ${esc(bdFrom(b))}${n ? `. ${esc(B.TIERS[n.tier].n)}: ${n.need} more` : ''}</small>`}</div></div>`;
    };
    modal({ title: mine ? 'YOUR BADGES' : 'BADGES', cls: 'om bdm', buttons: [{ label: 'GOT IT', value: true, cls: 'gold' }],
      html: `<p class="dim bd-lead">A badge makes one thing better in one situation. Four tiers: ${B.TIERS.slice(1).map(t => `<b style="color:${t.c}">${esc(t.n)}</b>`).join(', ')}. Ratings bring them and take them away. They never touch what Composure, Hustle and Compassion do.</p>
        ${B.GROUPS.map(([g, lab]) => `<div class="sec">${lab}</div>${B.LIST.filter(b => b.g === g).map(row).join('')}`).join('')}${me && !raw.gene ? bdProof(state && state.player && state.player.clu) : ''}` });
  }
  // in a game: the badge that decided a play. Yours always, the gene always, other people's from Gold up
  function badgePop(g, o) {
    const el = $('#pflash'), B = BDG(); if (!el || !B || !(o.me || o.id === 'gene' || o.tier >= 3)) return;
    const now = performance.now(); if (!o.me && o.id !== 'gene' && now - (g.bdAt || 0) < 6000) return;
    g.bdAt = now; $$('.bdpop', el.parentElement).forEach(x => x.remove());
    const d = document.createElement('div'), T = B.tierOf(B.BY_ID[o.id], o.tier); d.className = 'bdpop'; d.style.setProperty('--c', T.c);
    d.innerHTML = `${B.svg(o.id, o.tier, 30)}<span><b>${esc(o.name)}</b><small>${esc(o.me ? 'You' : o.who)}</small></span>`;
    el.parentElement.appendChild(d); setTimeout(() => d.remove(), 1900);
  }
  function tendEdit() {
    const T = TND(); if (!T || !state || !state.player) return;
    const me = rosterOf(state.player.teamId).find(x => x && x.isMe); if (!me) return;
    const raw = person(me).raw, nat = T.natural(raw), cur = tendOf(raw), ov = state.player.tendOv || {};
    const row = K => `<div class="tne-row ${ov[K.id] != null ? 'set' : ''}" data-k="${K.id}"><div class="tne-top"><span>${esc(K.label)}</span><b class="tne-v">${cur[K.id]}</b></div>
      <input type="range" min="0" max="100" step="1" value="${cur[K.id]}" data-nat="${nat[K.id]}" aria-label="${esc(K.label)}">
      <div class="tne-ends">${K.kind === 'slider' ? `<em>${esc(K.lo)}</em><em>${esc(K.hi)}</em>` : '<em>NEVER</em><em>ALWAYS</em>'}</div>
      <small class="tne-d">${esc(K.desc)} <i class="tne-n">Your game: ${nat[K.id]}</i></small></div>`;
    modal({ title: 'MY TENDENCIES', cls: 'tne', buttons: [{ label: 'CANCEL', value: null }, { label: 'MY GAME', value: 'reset' }, { label: 'SAVE', value: 'save', cls: 'gold' }],
      html: `<div class="tne-ed"><p class="dim sm">Leans, not rules. When the game plays you, the defence still decides what's there: a slasher still crosses back if his man over-commits.</p>
        ${T.GROUPS.map(([g, lab]) => `<div class="tn-gh">${esc(lab)}</div>${T.KEYS.filter(K => K.g === g).map(row).join('')}`).join('')}</div>` })
      .then(v => {
        if (v === 'reset') { simQ('setMyTend', state, null); Snd.play('tick'); toast('Tendencies follow your game again', 'good'); refreshHub(); return; }
        if (v !== 'save') return;
        const out = {};
        $$('.tne-ed .tne-row', app).forEach(r => { const i = $('input', r), val = +i.value, n0 = +i.dataset.nat; if (Math.abs(val - n0) >= 1) out[r.dataset.k] = val; });
        simQ('setMyTend', state, Object.keys(out).length ? out : null); Snd.play('coin'); toast(Object.keys(out).length ? 'Tendencies saved' : 'Tendencies follow your game', 'good'); refreshHub();
      });
  }
  document.addEventListener('input', e => {
    const r = e.target && e.target.closest ? e.target.closest('.tne-row') : null; if (!r) return;
    const b = $('.tne-v', r); if (b) b.textContent = e.target.value;
    r.classList.toggle('set', Math.abs(+e.target.value - +e.target.dataset.nat) >= 1);
  });
  function openPlayerCard(entry) {
    if (!entry) return;
    const x = person(entry.p, entry.team), t = entry.team || (x.isMe ? myTeam() : null), kit = kitOf(t, x.number);
    const w = x.look.weightLb, amHTML = (x.arch.desc ? `<p>${esc(x.arch.desc)}</p>` : '') + archFacts(x.raw, x.arch, { cls: 'sm', short: true, hint: x.isMe }) + potLine(x.raw, x.arch, { cls: 'sm' });
    const retired = x.raw.hof;
    const history = retired && x.raw.cx && statsOf(x.raw.id);
    const tw = retired && window.HR.Tweeter && window.HR.Tweeter.acct(state, 'p:' + x.raw.id);
    const cmEd = !retired && isCm() && !x.isMe && x.raw && x.raw.id;   // v66: the commissioner can edit anybody
    modal({ title: '', cls: 'pcm' + (x.superstar ? ' sup' : ''), buttons: cmEd ? [{ label: 'CLOSE', value: true, cls: 'teal' }, { label: 'EDIT', value: 'cmedit', cls: 'gold' }] : [{ label: 'CLOSE', value: true }, ...(tw ? [{ label: 'TWEETER', value: 'tweets', cls: 'teal' }] : [])],
      html: `<div class="pc-head">${pfImg(x.look, kit, 'big')}
          <div class="pc-id"><div class="pc-name">${esc(x.name)}</div>
            ${x.nick ? `<div class="pc-nick ${x.legend ? 'lg' : ''}">“${esc(x.nick)}”</div>${x.nickWhy ? `<div class="pc-why">${esc(x.nickWhy)}</div>` : ''}` : ''}
            <div class="pc-bdg">${x.legend ? legendTag() : ''}${x.superstar ? `<span class="tag gold">${glyph('crown', '#14122b')}SUPERSTAR</span>` : ''}${x.star && !x.superstar ? `<span class="tag gold">${glyph('star', '#14122b')}TEAM STAR</span>` : ''}${x.isMe ? '<span class="tag teal">YOU</span>' : ''}</div>
            <div class="pc-team">${t ? `<img class="logo xs" src="${logoURL(t)}" alt="">` : ''}<span>${t ? esc(t.abbr) + ' · ' : ''}#${esc(x.number)} · ${esc(x.pos)}${x.age ? ' · AGE ' + x.age : ''}</span></div></div>
          ${ovrBox(x.ovr, 'lg')}</div>
        ${retired ? `<div class="pst"><div class="sec">HALL OF FAME · CLASS OF ${yr(retired)}</div>
          <p>${esc(window.HR.Hall.resume(x.raw))} · ${x.raw.pts ?? window.HR.Hall.points(x.raw)} PTS</p>
          ${history ? careerBlock(history, true) + (history.games.length ? gamesBlock(history, false) : '') :
            '<p class="dim sm">This save recorded honors only. Season statistics are unavailable.</p>'}</div>` : statsHTML(x.isMe ? 'me' : x.raw.id, x.isMe) + intBlock(x.isMe ? 'me' : x.raw.id)}
        ${retired && !x.raw.attrs ? collegeBlock(x) : `
        <div class="pc-body">
          <div class="pc-fig">${bodyImg(x.look, kit, 2)}<i class="floor"></i></div>
          <div class="pc-info">
            <div class="pc-meas"><div><b>${ht(x.look.heightIn)}</b><small>HEIGHT</small></div><div><b>${w || '-'}</b><small>LB</small></div>
              <div class="ws"><b>${ht(wsOf(x.look))}</b><small>WINGSPAN</small></div><div class="ape aw-${apeWord(apeOf(x.look)).toLowerCase()}"><b>${apeTxt(apeOf(x.look))}</b><small>${({ PTERODACTYL: 'PTERO', AVERAGE: 'AVG' }[apeWord(apeOf(x.look))] || apeWord(apeOf(x.look))) + ' ARMS'}</small></div></div>
            ${physRow(physOf(x.look, x.attrs, x.pos, athOff(x.raw)), 'pc')}
            <div class="am-id t${x.arch.tier || 0}"><div class="am-top"><small>ARCHETYPE</small>${tierTag(x.arch)}</div><b class="am-name">${esc(x.arch.name)}</b></div>
          </div>
        </div>
        ${cmEd ? cmDecline(x.raw) : ''}
        ${retired ? '' : honorsHTML(x, t) + pcFront(x) + pcLoy(x)}
        ${retired ? '' : toolsBlock(x.raw)}
        ${collegeBlock(x)}
        <div class="pc-orig">${originChip(x.raw.origin)}${traitsHTML(x.raw, x.isMe)}</div>
        ${retired ? '' : badgesHTML(x.raw, x.name)}
        ${amHTML ? `<div class="arch-mini t${x.arch.tier || 0}">${amHTML}</div>` : ''}
        <div class="pc-attrs">${attrBars(x)}</div>
        ${tendHTML(x.raw, x.isMe)}`}` }).then(v => {
          if (v === 'cmedit') cmEditor(x.raw.id);
          if (v === 'tweets') openTweeter('p:' + x.raw.id);
        });
  }
  // ---------------------------------------------------------------- contract v9: stats, career table, game log, box scores
  const f1 = v => v == null ? '–' : (+v).toFixed(1);
  const fpct = v => v == null ? '–' : (+v).toFixed(1);
  const fpm = (v, d) => v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(+v).toFixed(d || 0);   // v138: plus-minus
  const fint = v => v == null ? '–' : String(Math.round(+v));
  const ma = (m, a, d) => m == null || a == null ? '–' : d ? `${(+m).toFixed(1)}-${(+a).toFixed(1)}` : `${m}-${a}`;
  function statsOf(id) { return state ? simQ('playerStats', state, id) : null; }
  function teamAbbr(id) { const t = teamById(id); return t ? t.abbr : '—'; }
  // [header, value(avg), class]
  const CAR_COLS = [
    ['GP', (a, r) => fint(r ? r.g : a.g), 'n'], ['GS', (a, r) => fint(a.gs), ''], ['MIN', a => f1(a.min), ''],
    ['PTS', a => f1(a.pts), 'k'], ['REB', a => f1(a.reb), 'k'], ['AST', a => f1(a.ast), 'k'], ['STL', a => f1(a.stl), ''], ['BLK', a => f1(a.blk), ''],
    ['FG%', a => fpct(a.fgp), ''], ['3P%', a => fpct(a.tpp), ''], ['FT%', a => fpct(a.ftp), ''],
    ['FGM-A', a => ma(a.fgm, a.fga, 1), 'w'], ['3PM-A', a => ma(a.tpm, a.tpa, 1), 'w'], ['FTM-A', a => ma(a.ftm, a.fta, 1), 'w'],
    ['OREB', a => f1(a.oreb), ''], ['DREB', a => f1(a.dreb), ''], ['TOV', a => f1(a.tov), ''], ['+/-', a => fpm(a.pm, 1), 'pm']];
  function careerTable(rows, career, opt) {
    opt = opt || {};
    if (!rows.length) return `<div class="st-empty">${esc(opt.empty || 'No games yet.')}</div>`;
    const tr = (r, a, cls, lead) => `<tr class="${cls || ''}">${lead}${CAR_COLS.map(c => `<td class="${c[2]}">${c[1](a)}</td>`).join('')}</tr>`;
    const body = rows.map(r => tr(r, r.avg, (r.cur ? 'cur' : '') + (r.gen ? ' gen' : ''),
      `<th class="yr"><b>${r.year}</b><span>${esc(r.abbr)}</span></th>`)).join('');
    const car = career && rows.length ? tr(null, career, 'car', `<th class="yr"><b>CAREER</b><span></span></th>`) : '';
    return `<div class="st-scroll"><table class="st-tbl"><thead><tr><th class="yr">SEASON</th>${CAR_COLS.map(c => `<th class="${c[2]}">${c[0]}</th>`).join('')}</tr></thead>
      <tbody>${body}${car}</tbody></table></div>`;
  }
  // game rows: [OPP, RESULT, MIN, PTS, REB, AST, STL, BLK, FG, 3P, FT, TOV]
  function gameTable(games, mine, opt) {
    if (!games.length) return `<div class="st-empty">${mine ? (opt && opt.played ? 'Box scores start with your next game.' : 'No games played yet this season.') : 'No games yet.'}</div>`;
    const rows = games.map(g => {
      const L = g.line, res = `<span class="${g.win ? 'rw' : 'rl'}">${g.win ? 'W' : 'L'}</span> ${g.us}-${g.them}`;
      const opp = `${g.po ? '<i class="po">PO</i>' : ''}${g.home ? 'vs' : '@'} <b>${esc(g.opp)}</b>`;
      const cells = !L ? `<td colspan="11" class="dnp">${g.sat ? 'RESTED' : 'DNP'}</td>` :
        [L.min, L.pts, L.reb, L.ast, L.stl, L.blk].map((v, i) => `<td class="${i === 1 ? 'k' : ''}">${fint(v)}</td>`).join('') +
        `<td class="w">${ma(L.fgm, L.fga)}</td><td class="w">${ma(L.tpm, L.tpa)}</td><td class="w">${ma(L.ftm, L.fta)}</td><td>${fint(L.tov)}</td><td class="pm">${fpm(L.pm)}</td>`;
      return `<tr ${mine && g.idx != null ? `data-act="box" data-arg="${g.idx}" class="tap"` : ''}><th class="yr opp">${opp}</th><td class="gres">${res}</td>${cells}</tr>`;
    }).join('');
    return `<div class="st-scroll"><table class="st-tbl games"><thead><tr><th class="yr">GAME</th><th>RESULT</th><th>MIN</th><th class="k">PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th class="w">FG</th><th class="w">3P</th><th class="w">FT</th><th>TOV</th><th class="pm">+/-</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  function seasonStrip(S, cls) {
    const a = S && S.cur && S.cur.reg, cell = (k, v) => `<div><b>${v}</b><small>${k}</small></div>`;
    const tAb = S && S.cur && S.cur.teamId ? teamAbbr(S.cur.teamId) : '';
    return `<div class="st-strip ${cls || ''}"><div class="st-sh"><span>${S ? S.year : ''} SEASON${tAb ? ' · ' + esc(tAb) : ''}</span><small>${a ? a.g + ' GP' : 'NO GAMES YET'}</small></div>
      <div class="st-cells">${cell('PPG', a ? f1(a.pts) : '–')}${cell('RPG', a ? f1(a.reb) : '–')}${cell('APG', a ? f1(a.ast) : '–')}${cell('FG%', a ? fpct(a.fgp) : '–')}${cell('3P%', a ? fpct(a.tpp) : '–')}${cell('MPG', a ? f1(a.min) : '–')}</div>
      ${S && S.cur && S.cur.po ? `<div class="st-po">PLAYOFFS: <b>${f1(S.cur.po.pts)}</b> PPG · <b>${f1(S.cur.po.reb)}</b> RPG · <b>${f1(S.cur.po.ast)}</b> APG · ${S.cur.po.g} GP</div>` : ''}</div>`;
  }
  function careerBlock(S, open) {
    if (!S) return '';
    const hasPo = S.poSeasons.length > 0;
    const note = S.generated ? `<p class="st-note">Seasons before ${S.year - S.season + 1} were played before your rookie year.</p>` : '';
    return `<details class="st-drop st-car" data-v="reg" ${open ? 'open' : ''}><summary><span>CAREER STATS</span><small>${S.seasons.length} SEASON${S.seasons.length === 1 ? '' : 'S'}</small><i class="chev"></i></summary>
      <div class="st-tabs"><button class="btn sm on" data-act="stv" data-arg="reg">REGULAR SEASON</button><button class="btn sm ${hasPo ? '' : 'off'}" data-act="stv" data-arg="po">PLAYOFFS</button></div>
      <div class="st-v v-reg">${careerTable(S.seasons, S.career, { empty: 'No games yet.' })}${note}</div>
      <div class="st-v v-po">${careerTable(S.poSeasons, S.poCareer, { empty: 'No playoff games yet.' })}</div>
      <p class="st-hint">Per-game averages. Swipe the table sideways for shooting, boards, turnovers and plus-minus.</p></details>`;
  }
  function gamesBlock(S, mine, open) {
    if (!S) return '';
    const n = S.games.length;
    return `<details class="st-drop st-gl" ${open ? 'open' : ''}><summary><span>${mine ? 'GAME LOG' : n === 1 ? 'LAST GAME' : 'LAST ' + (n || 5) + ' GAMES'}</span><small>${mine ? n + ' GAME' + (n === 1 ? '' : 'S') : ''}</small><i class="chev"></i></summary>
      ${gameTable(S.games, mine, { played: !!(S.cur && S.cur.reg) })}${mine && n ? '<p class="st-hint">Tap a game for the full box score.</p>' : ''}</details>`;
  }
  function statsHTML(id, mine) {
    const S = statsOf(id);
    if (!S) return '';
    return `<div class="pst">${seasonStrip(S)}${careerBlock(S, false)}${gamesBlock(S, mine, false)}</div>`;
  }
  // full box score of one of your games
  function openBox(idx) {
    const B = simQ('boxScore', state, idx == null || idx === '' ? null : +idx);
    if (!B) { toast('No box score for that game', 'bad'); return; }
    const tU = teamById(B.us.teamId), tT = teamById(B.them.teamId), win = B.us.pts > B.them.pts;
    const side = (S, t, key) => {
      const rows = S.rows.map(r => {
        const L = r.line, nm = String(r.name || '').split(' '), short = nm.length > 1 ? nm[0][0] + '. ' + nm.slice(1).join(' ') : r.name;
        const lead = `<th class="yr pl" ${r.id ? `data-act="pcid" data-arg="${esc(r.id)}"` : ''}><b>${esc(short)}${r.isMe ? ' <span class="tag you">YOU</span>' : ''}</b><span>${esc(r.pos)}${L.gs ? ' · S' : ''}</span></th>`;
        if (!L.g) return `<tr class="dnp-row">${lead}<td colspan="13" class="dnp">${r.isMe ? 'RESTED' : 'DNP'}</td></tr>`;
        return `<tr class="${r.isMe ? 'me' : ''}">${lead}${[L.min, L.pts, L.reb, L.ast, L.stl, L.blk, L.tov].map((v, i) => `<td class="${i === 1 ? 'k' : ''}">${fint(v)}</td>`).join('')}
          <td class="w">${ma(L.fgm, L.fga)}</td><td class="w">${ma(L.tpm, L.tpa)}</td><td class="w">${ma(L.ftm, L.fta)}</td><td>${fint(L.oreb)}</td><td>${fint(L.dreb)}</td><td class="pm">${fpm(L.pm)}</td></tr>`;
      }).join('');
      const tot = S.rows.reduce((o, r) => { ['pts', 'reb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb'].forEach(k => o[k] += +r.line[k] || 0); return o; },
        { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0 });
      const pc = (m, a) => a ? Math.round(m / a * 1000) / 10 : 0;
      return `<div class="st-v v-${key}"><div class="st-scroll"><table class="st-tbl box"><thead><tr><th class="yr">${t ? logo(t, 'xs') : ''}${esc(S.abbr)}</th><th>MIN</th><th class="k">PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TOV</th><th class="w">FG</th><th class="w">3P</th><th class="w">FT</th><th>OREB</th><th>DREB</th><th class="pm">+/-</th></tr></thead>
        <tbody>${rows}<tr class="car"><th class="yr"><b>TEAM</b><span></span></th><td></td><td class="k">${tot.pts}</td><td>${tot.reb}</td><td>${tot.ast}</td><td>${tot.stl}</td><td>${tot.blk}</td><td>${tot.tov}</td><td class="w">${tot.fgm}-${tot.fga}</td><td class="w">${tot.tpm}-${tot.tpa}</td><td class="w">${tot.ftm}-${tot.fta}</td><td>${tot.oreb}</td><td>${tot.dreb}</td><td></td></tr>
        <tr class="pct"><th class="yr"><b></b><span></span></th><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td class="w">${pc(tot.fgm, tot.fga)}%</td><td class="w">${pc(tot.tpm, tot.tpa)}%</td><td class="w">${pc(tot.ftm, tot.fta)}%</td><td></td><td></td><td></td></tr></tbody></table></div></div>`;
    };
    modal({ title: '', cls: 'boxm', buttons: [{ label: 'CLOSE', value: true }],
      html: `<div class="bx-head"><div class="bx-lab">${B.po ? '<span class="tag gold">PLAYOFFS</span>' : ''}<span class="tag">${esc(B.label || '')}</span><span class="tag">${B.year}</span></div>
        <div class="bx-score"><div class="bx-t ${win ? 'win' : ''}">${tU ? logo(tU, 'lg') : ''}<b>${esc(B.us.abbr)}</b><span>${B.us.pts}</span></div><div class="bx-at">${B.home ? 'VS' : 'AT'}</div>
          <div class="bx-t ${win ? '' : 'win'}">${tT ? logo(tT, 'lg') : ''}<b>${esc(B.them.abbr)}</b><span>${B.them.pts}</span></div></div></div>
        <div class="st-drop st-box" data-v="us"><div class="st-tabs"><button class="btn sm on" data-act="stv" data-arg="us">${esc(B.us.abbr)}</button><button class="btn sm" data-act="stv" data-arg="them">${esc(B.them.abbr)}</button></div>
        ${side(B.us, tU, 'us')}${side(B.them, tT, 'them')}</div>
        <p class="st-hint">S = starter. +/- is how the score moved with him on the floor. Tap a player for their card.</p>` });
  }
  // v103: where he came from: high school, college, the years there. The button opens his whole story.
  function collegeBlock(x) {
    if (x.isMe || !Cg()) return ''; if (x.raw.hof) window.HR.College.tick(state);
    const col = x.raw.col || Cg().colOf(x.raw.id); if (!col) return '';   // v153: a Hall of Famer's college years are in the archive
    const h = Cg().proCard({ col }); return h + (col.pro ? '' : `<button class="btn wide" data-act="collegeOf" data-arg="${esc(x.raw.id)}">HIS COLLEGE YEARS</button>`);
  }
  function openCollege(page, arg) {
    if (!Cg()) return; $$('.modal-bg', app).forEach(m => m.remove());
    if (!Cg().open(page, arg)) toast('No college season in this save yet', '');
  }
  // open a player card from an id (box scores, leaders)
  function openCardById(id) {
    if (!id || !state) return;
    if (id === 'me') { const me = rosterOf(state.player.teamId).find(x => x && x.isMe); if (me) openPlayerCard({ p: me, team: myTeam() }); return; }
    for (const t of (state.league && state.league.teams) || []) {
      if (t.roster.some(p => p.id === id)) { const p = rosterOf(t.id).find(x => x && x.id === id); if (p) openPlayerCard({ p, team: t }); return; }
    }
    const r = window.HR.Hall && window.HR.Hall.find(state, id);
    if (r && r.hof) { openPlayerCard({ p: r, team: teamById(r.tid) }); return; }
    if (Cg() && window.HR.CollegeStory.person(state, id)) { openCollege('person', id); return; }   // v103: retired, but his college years are on file
    toast('That player has left the league', 'bad');
  }
  function stView(a, b) {
    if (!b || b.classList.contains('off')) return;
    const box = b.closest('.st-drop'); if (!box) return;
    box.dataset.v = a;
    $$('.st-tabs .btn', box).forEach(x => x.classList.toggle('on', x.dataset.arg === a));
  }
  // League tab: real per-game leaders
  function leadersCard() {
    const cats = [['pts', 'POINTS'], ['reb', 'REBOUNDS'], ['ast', 'ASSISTS'], ['stl', 'STEALS'], ['blk', 'BLOCKS'], ['tpm', 'THREES']];
    const blocks = cats.map(([k, lab]) => {
      const L = simQ('statLeaders', state, k, 3) || [];
      if (!L.length) return '';
      return `<div class="ld-cat"><small>${lab}</small>${L.map((x, i) => `<button class="ld-row ${x.isMe ? 'me' : ''}" data-act="pcid" data-arg="${esc(x.id)}">${logo(teamById(x.teamId) || {}, 'sm')}<span>${esc(String(x.name).split(' ').slice(-1)[0])}</span><b>${f1(x.val)}</b></button>`).join('')}</div>`;
    }).join('');
    return blocks ? `<div class="sec">STAT LEADERS · PER GAME</div><div class="card leaders">${blocks}</div>` : '';
  }
  // ---------------------------------------------------------------- contract v8: origins + intangibles
  const ORI = () => window.HR.Origins || null;
  const TRAIT_DEF = [['composure', 'Composure', 'COMPOSURE'], ['hustle', 'Hustle', 'HUSTLE'], ['compassion', 'Compassion', 'COMPASSION']];
  function oView(id) { return simQ('originView', id || 'normal') || { id: 'normal', name: 'Normal', rarity: 'common', rarityLabel: 'Common', color: '#b8b3dd', desc: '', effects: [], chance: 0.43 }; }
  const traitsOf = x => (x && x.traits) || { composure: 50, hustle: 50, compassion: 50 };
  const tGrade = v => simQ('traitGrade', v) || (v >= 70 ? 'B+' : v >= 55 ? 'C+' : 'C');
  const pctTxt = c => { const v = c * 100; return (v >= 1 ? +v.toFixed(1) : +v.toFixed(2)) + '%'; };
  // one effect chip: "+8 COMPOSURE" (green) / "-3 FT CEILING" (red)
  function effChips(v, cls) {
    const extra = { c_liga: ['DRAFTED AT 20', 'LOW FAME'], c_chosen: ['70 OVR START', 'HUGE FAME', 'THE SPOTLIGHT'] }[v.id] || [];
    const ex = extra.map(t => `<span class="o-eff up k-note">${esc(t)}</span>`).join('');
    if (!v.effects.length && !ex) return `<div class="o-effs ${cls || ''}"><span class="o-eff none">NO BONUSES · NO DRAWBACKS</span></div>`;
    return `<div class="o-effs ${cls || ''}">${ex}${v.effects.map(e => {
      const lab = e.kind === 'trait' ? e.label.toUpperCase() : e.kind === 'fame' ? 'FAME' : e.kind === 'age' ? 'LONGEVITY' : e.kind === 'loy' ? 'LOYALTY' : e.key === 'all' ? 'ALL CEILINGS' : (SHORT[e.key] || e.key) + ' CEILING';
      return `<span class="o-eff ${e.v > 0 ? 'up' : 'dn'} k-${e.kind}">${e.v > 0 ? '+' : '−'}${Math.abs(e.v)} ${esc(lab)}</span>`; }).join('')}</div>`;
  }
  // tappable origin chip (opens the origin's story)
  function originChip(id, cls) {
    const v = oView(id);
    return `<button class="ochip ${cls || ''}" style="--rc:${v.color}" data-act="origin" data-arg="${esc(v.id)}"><small>ORIGIN</small><b>${esc(v.name)}</b><i>${esc(v.rarityLabel.toUpperCase())}</i></button>`;
  }
  function openOrigin(id) {
    const v = oView(id);
    modal({ title: '', cls: 'om', buttons: [{ label: 'CLOSE', value: true }],
      html: `<div class="om-card" style="--rc:${v.color}"><div class="om-rar">${esc(v.rarityLabel.toUpperCase())}${v.neg ? ' · BAD LUCK' : ''}</div>
        <div class="om-name">${esc(v.name)}</div><p class="om-desc">“${esc(v.desc)}”</p>${effChips(v)}
        <div class="om-odds">About ${pctTxt(v.chance)} of players come from here.</div></div>` });
  }
  const LOY = () => window.HR.Loyalty;   // v117
  function openTraitInfo() {
    const T = (ORI() && ORI().TRAITS) || [];
    modal({ title: 'MENTAL TRAITS', cls: 'om', buttons: [{ label: 'GOT IT', value: true, cls: 'gold' }],
      html: `<div class="ti-list">${T.map(t => `<div class="ti"><b>${esc(t.label.toUpperCase())}</b><p>${esc(t.desc)}</p></div>`).join('')}<div class="ti"><b>LOYALTY</b><p>${esc(LOY().ABOUT)}</p></div>
        <p class="dim sm">Scale 25-99, league average 50. Your origin sets where you start. Composure grows with experience (and clutch plays); hustle fades late in a career. Compassion moves with the career: honours and titles raise it, losing seasons and missed playoffs lower it, and it fades a little after 33. They are separate from your 13 ratings and from Intangibles.</p>
        <p class="dim sm">Every player's decline starts at an age from 32 to 36, the later ages rarer. High compassion and an origin with longevity push it later.</p>
        <p class="dim sm">Other players' mental traits show as scouting grades (A+ to F).</p></div>` });
  }
  // the three mental traits (called intangibles before v138): exact numbers for you, scouting grades for everyone else
  function traitsHTML(x, mine) {
    const t = traitsOf(x);
    return `<div class="trts ${mine ? 'mine' : ''}">${TRAIT_DEF.map(([k, , L]) => {
      const v = Math.round(+t[k] || 50), g = tGrade(v);
      return mine ? `<div class="trt"><span class="trt-l">${L}</span><span class="bar"><i style="width:${v}%;--c:${statColor(v)}"></i></span><b style="color:${statColor(v)}">${v}</b></div>`
        : `<div class="trt g"><span class="trt-l">${L}</span><b class="trt-g" style="color:${gradeColor(g)}">${g}</b></div>`;
    }).join('')}</div>`;
  }
  // ---- origin picker (creation, and one free choice for careers that started before origins)
  let OP = null;   // { od, mode }
  function opDraft(mode) {
    if (mode === 'old') { const P = state.player; P.originDraft = P.originDraft || { origin: P.origin || 'normal', rolls: (ORI() && ORI().ROLLS) || 3, rolled: false }; return P.originDraft; }
    draft.od = draft.od || { origin: 'normal', rolls: (ORI() && ORI().ROLLS) || 3, rolled: false };
    return draft.od;
  }
  function pickerHTML() {
    const O = ORI(); if (!O || !OP) return '';
    const od = OP.od, cur = oView(od.origin);
    const rows = O.RARITIES.map(r => {
      const list = O.BY_RARITY[r.id] || [], free = r.id === 'common' || r.id === 'uncommon';
      return `<div class="op-tier" style="--rc:${r.color}"><div class="op-th"><b>${esc(r.label.toUpperCase())}</b><small>${pctTxt(r.p)} PER ROLL${free ? ' · PICK FREELY' : ' · ROLL ONLY'}</small></div>
        ${list.map(o => { const on = o.id === od.origin, lock = !free || od.rolled; return `<div class="op-row ${on ? 'on' : ''} ${lock ? 'lock' : ''}">
          <button class="op-info" data-act="origin" data-arg="${o.id}"><b>${esc(o.name)}</b><small class="op-pc">${pctTxt(O.chanceOf(o.id))}</small>${o.neg ? '<i class="neg">BAD LUCK</i>' : ''}${effChips(oView(o.id), 'sm')}</button>
          ${on ? `<span class="op-cur">${ico('check', 'sm')}</span>` : lock ? `<span class="op-lk">${ico('lock', 'sm')}</span>` : `<button class="btn sm op-pick" data-act="oPick" data-arg="${o.id}">PICK</button>`}</div>`; }).join('')}</div>`;
    }).join('');
    return `<div class="op-cur-card" style="--rc:${cur.color}"><small>YOUR ORIGIN</small><div class="op-cn"><b>${esc(cur.name)}</b><i>${esc(cur.rarityLabel.toUpperCase())}</i></div>
        <p>“${esc(cur.desc)}”</p>${effChips(cur)}</div>
      <div class="op-roll"><button class="btn ${od.rolls > 0 ? 'gold' : 'off'} op-rb" data-act="oRoll">${glyph('dice', od.rolls > 0 ? '#14122b' : '#9d97c9')}<span>ROLL</span><small>${od.rolls} LEFT</small></button>
        <p>${od.rolled ? 'You rolled, so your origin is locked to the dice. Keep it or roll again.' : `Pick any Common or Uncommon origin, or roll for a shot at Rare, Epic or Legendary. Once you roll you keep what you get, bad luck included (${od.rolls} rolls).`}</p></div>
      ${rows}`;
  }
  function renderPicker(flashIt) {
    const m = $('.modal.opk .m-scroll', app); if (!m) return;
    const top = m.scrollTop; m.innerHTML = pickerHTML(); m.scrollTop = flashIt ? 0 : top;
    if (flashIt) { const c = $('.op-cur-card', m); retrigger(c, 'pop'); }
  }
  function openOriginPicker(mode) {
    if (!ORI()) { toast('Origins failed to load', 'bad'); return; }
    if (mode === 'old' && !(state && state.player && state.player.originPick)) return;
    OP = { mode, od: opDraft(mode) };
    const p = modal({ title: 'CHOOSE YOUR ORIGIN', cls: 'opk', cancel: false, html: pickerHTML(),
      buttons: mode === 'old' ? [{ label: 'LATER', value: false }, { label: 'CONFIRM', value: true, cls: 'gold' }] : [{ label: 'DONE', value: true, cls: 'gold' }] });
    p.then(ok => {
      const cur = OP; OP = null;
      if (!cur) return;
      if (cur.mode === 'old') {
        save();
        if (!ok) return;
        const r = sim('setMyOrigin', state, cur.od.origin);
        if (r && r.ok) { delete state.player.originDraft; save(); Snd.play('perfect'); toast('Origin set: ' + oView(cur.od.origin).name, 'good'); renderTab(true); }
        else toast((r && r.reason) || 'Could not set origin', 'bad');
      } else if (draft) refreshCreate();
    });
  }
  function originPick(id) {
    if (!OP) return; const od = OP.od;
    if (od.rolled) { Snd.play('bad'); toast('You rolled: your origin is locked to the dice', 'bad'); return; }
    if (!ORI().pickable(id)) { Snd.play('bad'); toast('Rare and better origins only come from a roll', 'bad'); return; }
    od.origin = id; renderPicker(true); if (OP.mode === 'old') save();
  }
  function originRoll() {
    if (!OP) return; const od = OP.od, O = ORI();
    if (od.rolls <= 0) { Snd.play('bad'); toast('No rolls left', 'bad'); return; }
    od.rolls--; od.rolled = true; od.origin = O.roll(Math.random);
    if (OP.mode === 'old') save();
    const v = oView(od.origin), r = v.rarity;
    renderPicker(true);
    if (r === 'legendary' || r === 'epic') { Snd.play('perfect'); flash(v.color); bigText(v.rarityLabel.toUpperCase() + '!', 'gold', 1200); }
    else if (v.neg) { Snd.play('bad'); shake(); }
    else Snd.play(r === 'rare' ? 'coin' : 'tick');
    toast(`${v.rarityLabel}: ${v.name}`, v.neg ? 'bad' : r === 'common' ? '' : 'good');
  }
  // creation card + Player tab card
  function originCreateHTML() {
    const od = opDraft('create'), v = oView(od.origin);
    return `<div class="ar-top"><small>ORIGIN</small><span class="tag" style="background:${v.color};color:#14122b">${esc(v.rarityLabel.toUpperCase())}</span></div>
      <button class="oc-name" data-act="origin" data-arg="${esc(v.id)}"><b>${esc(v.name)}</b><span>${glyph('arrowR', '#9d97c9')}</span></button>
      ${effChips(v, 'sm')}
      <button class="btn sm ${od.rolled ? '' : 'teal'} oc-btn" data-act="oPicker" data-arg="create">${glyph('dice', od.rolled ? '#f4f1ff' : '#14122b')}<span>${od.rolled ? `ROLLED · ${od.rolls} LEFT` : 'PICK OR ROLL'}</span></button>`;
  }
  // v12: composure under pressure + fans after a game, and the Chosen One's spotlight
  const fansTxt = n => { n = Math.round(+n || 0); return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n); };
  function mindHTML(M) {
    if (!M) return '';
    const bits = [];
    if (M.delta) bits.push(`<div class="pm-c ${M.delta < 0 ? 'dn' : 'up'}"><b>${M.delta > 0 ? '+' : ''}${M.delta} COMPOSURE</b><small>${esc((M.why || []).join(' · '))}${M.mult > 1 ? ' · <i>SPOTLIGHT x' + M.mult + '</i>' : ''}</small></div>`);
    if (M.gene) bits.push(`<div class="pm-c up"><b>CLUTCH GENE</b><small>You proved it. Late in a tight game, the ball finds you and the shot is better</small></div>`);   // v119
    if (M.freed) bits.push(`<div class="pm-c up"><b>THE SPOTLIGHT IS YOURS</b><small>Composure A: the pressure penalty is gone for good</small></div>`);
    bits.push(`<div class="pm-f"><small>FANS</small><b>${fansTxt(M.fans)}</b><i class="${M.fansDelta < 0 ? 'dn' : 'up'}">${M.fansDelta >= 0 ? '+' : '−'}${fansTxt(Math.abs(M.fansDelta || 0))}</i>${M.merch ? `<span>${ico('cash', 'sm')}+${esc(usdS(M.merch))} merch</span>` : ''}</div>`);
    if (M.hatersDelta) bits.push(`<div class="pm-c ${M.hatersDelta > 0 ? 'dn' : 'up'}"><b>${M.hatersDelta > 0 ? '+' + M.hatersDelta + ' HATERS' : '−' + Math.abs(M.hatersDelta) + ' HATERS'}</b><small>${M.hatersDelta > 0 ? esc((M.hatersWhy || []).join(' · ')) + ' · hurts your public image' : 'A big win quieted some of them'}</small></div>`);   // v31.2
    return `<div class="card pg-mind">${bits.join('')}</div>`;
  }
  function spotlightHTML(p) {
    if (!p || !p.spotlight) return '';
    const c = Math.round(+(p.traits && p.traits.composure) || 50);
    return p.spotlight === 'won' ? `<div class="spot won"><b>THE SPOTLIGHT</b><small>Beaten. Pressure hits you like anyone else now.</small></div>`
      : `<div class="spot"><b>THE SPOTLIGHT</b><small>Pressure costs 3x Composure until you reach A (77). You're at ${c}.</small><span class="bar"><i style="width:${clamp(c / 77 * 100, 0, 100)}%;--c:var(--gold)"></i></span></div>`;
  }
  // v20: a second origin picked up along the way (The Miss, from the Chosen One's flashback). It sits under the first one.
  const o2Desc = (p, v) => p.draft && p.draft.from === 'hs' ? String(v.desc).replace('in college', 'in high school') : v.desc;
  function origin2HTML(p) {
    const v = oView(p.origin2);
    return `<div class="oc-two" style="--rc:${v.color}"><small>SECOND ORIGIN</small>${originChip(p.origin2, 'wide')}<p class="oc-desc">“${esc(o2Desc(p, v))}”</p>${effChips(v, 'sm')}</div>`;
  }
  function originCardHTML(p) {
    const v = oView(p.origin);
    return `<div class="card orig-card" style="--rc:${v.color}">
      <div class="ar-top"><small>ORIGIN &amp; MENTAL TRAITS</small><button class="btn qbtn" data-act="trInfo" aria-label="What are mental traits?">?</button></div>
      ${originChip(p.origin, 'wide')}
      <p class="oc-desc">“${esc(v.desc)}”</p>${effChips(v, 'sm')}
      ${p.origin2 ? origin2HTML(p) : ''}
      ${p.originPick ? `<button class="btn gold wide oc-pick" data-act="oPicker" data-arg="old">${glyph('dice', '#14122b')}<span>CHOOSE YOUR ORIGIN</span></button><p class="dim sm">Your career started before origins existed, so you get one free choice.</p>` : ''}
      ${spotlightHTML(p)}
      ${traitsHTML(p, true)}</div>`;
  }
  function coachCard(t, cls) {
    const c = (t && t.coach) || null;
    if (!c) return '';
    return `<div class="card coach ${cls || ''}" style="--tc:${t.primary}">
      <div class="co-fig">${bodyImg(c.look || {}, kitOf(t, 0), cls === 'mini' ? 1.5 : 2, 'coach')}<i class="floor"></i></div>
      <div class="co-mid"><small class="co-lab">${glyph('whistle', '#9d97c9')} HEAD COACH</small>
        <div class="co-name">${esc(c.name || 'Coach')}</div>
        ${c.style ? `<span class="tag gold co-style">${esc(c.style)}</span>` : ''}
        ${c.desc ? `<p class="co-desc">“${esc(c.desc)}”</p>` : ''}
        ${c.rating != null ? `<div class="co-rt"><small>RATING</small><span class="bar"><i style="width:${clamp(+c.rating, 0, 100)}%;--c:${statColor(+c.rating)}"></i></span><b>${Math.round(c.rating)}</b></div>` : ''}
      </div></div>`;
  }
  // the coaching brain's read of a team (scheme, stars, plays, roles); null if the sim has no coach module
  function identityOf(t) { const v = t ? simQ('teamIdentity', state, t.id) : null; return v && v.scheme ? v : null; }
  function roleMap(idn) { const m = {}; (idn && idn.roles || []).forEach(r => { m[r.id] = r; }); return m; }
  function identityCard(t, idn, mini) {
    if (!idn) return '';
    const me = (idn.roles || []).find(r => r.isMe);
    const fitC = idn.fit.score >= 85 ? 'teal' : idn.fit.score >= 74 ? 'gold' : idn.fit.score >= 62 ? '' : 'coral';
    return `<div class="card offid ${mini ? 'mini' : ''}" style="--tc:${t.primary}">
      <small class="co-lab">${glyph('whistle', '#9d97c9')} OFFENSE · HOW THEY PLAY</small>
      <div class="oi-name">${esc(idn.scheme)}</div>
      <p class="oi-desc">${esc(idn.desc)}</p>
      ${idn.builtAround.length ? `<div class="oi-stars"><small>BUILT AROUND</small>${idn.builtAround.map(b => `<span class="oi-star ${b.isMe ? 'me' : ''}">${glyph('star', '#ffd23f')}<b>${esc(b.isMe ? 'YOU' : b.name)}</b><i>${esc(b.typeLabel)}</i></span>`).join('')}</div>` : ''}
      ${me ? `<div class="oi-me"><small>YOUR ROLE</small><b>${esc(me.label)}</b><span>${esc(me.note.charAt(0).toUpperCase() + me.note.slice(1))}.</span></div>` : ''}
      <div class="oi-plays"><small>GO-TO PLAYS</small>${idn.plays.map(pl => `<div class="oi-pl"><span>${esc(pl.name)}</span><span class="bar"><i style="width:${clamp(pl.pct * 2.5, 4, 100)}%;--c:var(--gold)"></i></span><b>${pl.pct}%</b></div>`).join('')}</div>
      <div class="oi-fit"><span class="tag ${fitC}">${esc(idn.fit.label.toUpperCase())} · ${idn.fit.score}</span>${idn.fit.notes.length ? `<span class="oi-notes">${idn.fit.notes.map(esc).join(' · ')}</span>` : ''}</div>
      ${idn.coachTwist ? `<p class="oi-twist">${esc(idn.coachTwist.text)}</p>` : ''}
    </div>`;
  }
  function rosterHTML(t, idn) {
    const list = rosterOf(t.id);
    if (!list.length) return '<div class="card dim center">No roster yet.</div>';
    const rm = roleMap(idn === undefined ? identityOf(t) : idn), row = p => personRow(p, t, undefined, rm[p.id] || (Object.keys(rm).length ? { role: 'bench', label: 'Deep bench' } : null));
    return `<div class="sec">STARTING FIVE</div><div class="plist">${list.slice(0, 5).map(row).join('')}</div>
      ${list.length > 5 ? `<div class="sec">BENCH · ${list.length - 5}</div><div class="plist">${list.slice(5).map(row).join('')}</div>` : ''}`;
  }
  // contract v7: titles + the one franchise legend (or who is closest to becoming it)
  function historyCard(t) {
    const h = t ? simQ('teamHistory', state, t.id) : null;
    if (!h) return '';
    const R = h.rule || { years: 20, asWithRing: 12, asOnly: 14, rings: 2 }, L = h.legend, W = h.watch;
    const titles = h.titles || [];
    let leg;
    if (L) {
      const kit = kitOf(t, L.number);
      leg = `<div class="fh-leg">${pfImg(L.look || {}, kit, 'sm')}<div class="fh-lid"><small>FRANCHISE LEGEND · SINCE ${yr(L.season)}</small>
        <b class="fh-nick">“${esc(L.nick)}”</b><span class="fh-name">${esc(L.name)}${L.isMe ? ' <span class="tag you">YOU</span>' : ''}${L.retired ? ' <i>retired ' + yr(L.retired) + '</i>' : ''}</span>
        <span class="fh-res">${L.yrs} seasons · ${L.as}× All-Star · ${L.rings} title${L.rings === 1 ? '' : 's'}</span></div></div>`;
    } else {
      leg = `<div class="fh-empty"><small>FRANCHISE LEGEND</small><b>“${esc(h.legendTitle)}” is still unclaimed</b>
        <p>Only one player in team history can earn it: ${R.years} seasons here, plus ${R.asWithRing} All-Star picks and a title, or ${R.asOnly} All-Star picks, or ${R.rings} titles.</p>
        ${W ? `<div class="fh-watch"><small>LEGEND WATCH</small><span><b>${esc(W.isMe ? 'YOU' : W.name)}</b> · ${W.yrs}/${R.years} seasons · ${W.as}× All-Star · ${W.rings} title${W.rings === 1 ? '' : 's'}</span></div>` : ''}</div>`;
    }
    return `<div class="card fhist" style="--tc:${t.primary}"><small class="co-lab">${ico('trophy', 'sm')} FRANCHISE HISTORY</small>
      <div class="fh-titles"><b>${titles.length}</b><span>${titles.length === 1 ? 'TITLE' : 'TITLES'}</span>${titles.length ? `<div class="fh-yrs">${titles.map(s => `<button class="fh-yr" data-act="hros" data-arg="${s}:${esc(t.id)}" aria-label="${yr(s)} championship roster">${yr(s)}<i class="chev"></i></button>`).join('')}</div><small class="fh-tip">Tap a title for the roster that won it.</small>` : '<em>No banners yet</em>'}</div>
      ${leg}</div>`;
  }
  function openTeam(id) {
    const t = teamById(id); if (!t) return;
    const R = records(), r = R[t.id];
    modal({ title: '', cls: 'tmm', buttons: [{ label: 'CLOSE', value: true }],
      html: `<div class="tm-head" style="--tc:${t.primary}">${logo(t, 'lg')}<div><div class="tm-city">${esc(t.city)}</div><div class="tm-name">${esc(t.name)}${stratTag(t)}</div>
        <div class="tm-rec">${r ? `${r.w}-${r.l} · #${r.rank} IN LEAGUE` : ''}</div></div></div>
        ${historyCard(t)}${HY().team(t.id)}${coachCard(t, 'mini')}${gmCard(t, 'mini')}${marketCard(t)}${financeCard(t, false)}${identityCard(t, identityOf(t), true)}${rosterHTML(t)}` });
  }

  // ------------------------------------------------------------------ v24 FRONT OFFICE: contracts, the cap, GMs, relationships
  const FOc = () => { const S = Sim(); return (S && S.FO && state && state.fo) ? S.FO : null; };
  const $M = k => { k = +k || 0; const m = k / 1000; return '$' + (m >= 100 ? Math.round(m) : m >= 10 ? Math.round(m * 10) / 10 : Math.round(m * 100) / 100) + 'M'; };
  const yr = s => simQ('yearOf', s) || s;
  const relCls = v => v >= 30 ? 'teal' : v >= 10 ? 'gold' : v > -10 ? 'flat' : 'coral';
  const relWordOf = v => { const F = FOc(); return F ? F.relWord(v) : ''; };
  const TIER_CLS = ['teal', 'gold', 'coral', 'coral'];
  function relMeter(label, v, word, who) {
    const pct = clamp((v + 100) / 2, 0, 100);
    return `<div class="rel-row ${who ? 'named' : ''}"><small>${esc(label)}</small>${who ? `<em>${esc(who)}</em>` : ''}<span class="rel-bar"><i style="left:${pct}%"></i></span><b class="rc-${relCls(v)}">${esc(word || relWordOf(v))}</b></div>`;
  }
  function gmBars(g) {
    const row = (l, v, lo, hi) => `<div class="gm-bar"><small>${l}</small><span class="bar"><i style="width:${clamp(v, 3, 100)}%;--c:${v >= 67 ? 'var(--coral)' : v <= 33 ? 'var(--teal)' : 'var(--gold)'}"></i></span><b>${v}</b><em>${v >= 67 ? hi : v <= 33 ? lo : ''}</em></div>`;
    return `<div class="gm-bars">${row('RISK', g.risk, 'cautious', 'gambler')}${row('EGO', g.ego, 'patient', 'proud')}${row('BUSINESS', g.biz, 'loyal', 'cold')}</div>`;
  }
  function gmCard(t, cls) {
    const g = t ? simQ('gmView', state, t.id) : null;
    if (!g) return '';
    const mine = t.id === state.player.teamId;
    return `<div class="card coach fo-gm ${cls || ''}" style="--tc:${t.primary}">
      <div class="co-fig">${bodyImg(g.look || {}, kitOf(t, 0), cls === 'mini' ? 1.5 : 2, 'coach')}<i class="floor"></i></div>
      <div class="co-mid"><small class="co-lab">${ico('contract', 'sm')} GENERAL MANAGER · ${g.seasons <= 1 ? 'FIRST SEASON' : g.seasons + ' SEASONS'}</small>
        <div class="co-name">${esc(g.name)}</div>
        <span class="tag gold co-style">${esc(g.type)}</span>
        <p class="co-desc">“${esc(g.typeDesc)}”</p>
        ${gmBars(g)}
        ${g.drafts ? `<div class="gm-rep"><small>DRAFTS FOR</small><b>${esc(g.drafts)}</b></div>` : ''}<div class="gm-rep"><small>REPUTATION</small><b>${esc(g.repWord)}</b>${g.tags.map(x => `<span class="tag">${esc(x)}</span>`).join('')}</div>
        ${mine && g.rel != null ? relMeter('YOU', g.rel, g.relWord) : ''}
      </div></div>`;
  }
  function payBar(f) {
    const top = Math.max(240000, f.payroll + 10000), at = v => clamp(v / top * 100, 0, 100);
    return `<div class="pay-bar t${f.tier}"><i style="width:${at(f.payroll)}%"></i>
      <u class="m cap" style="left:${at(f.cap)}%"><span>CAP</span></u><u class="m a1" style="left:${at(f.apron1)}%"></u><u class="m a2" style="left:${at(f.apron2)}%"><span>2ND</span></u></div>`;
  }
  // v24.2 (Shine): where a team stands, as a box next to its name: Contending, Developing or Rebuilding
  const STRAT_LAB = { contend: ['CONTENDING', 'gold'], middle: ['DEVELOPING', 'teal'], rebuild: ['REBUILDING', 'coral'] };
  function stratTag(t) {
    const f = t && FOc() ? simQ('financeView', state, t.id) : null, s = f && STRAT_LAB[f.strat];
    return s ? `<span class="tag tm-strat ${s[1]}">${s[0]}</span>` : '';
  }
  // v24.2 (Shine): the team's market gets its own section
  const MKT = [['small', 'SMALL'], ['mid', 'MID-SIZE'], ['big', 'BIG']];
  function marketCard(t) {
    const f = t ? simQ('financeView', state, t.id) : null;
    if (!f) return '';
    const m = MKT.find(x => x[0] === f.market) || MKT[1], adj = f.spend - f.budget;
    return `<div class="card fo-mktsz" style="--tc:${t.primary}"><small class="co-lab">${ico('coin', 'sm')} MARKET SIZE</small>
      <div class="ms-head"><b>${m[1]} MARKET</b></div>
      <div class="ms-steps">${MKT.map(x => `<i class="${x[0] === f.market ? 'on' : ''}">${x[1]}</i>`).join('')}</div>
      <div class="fp-facts"><div><b>${$M(f.budget)}</b><small>OWNER'S USUAL PAYROLL</small></div><div><b>${$M(f.spend)}</b><small>WILL SPEND THIS YEAR</small></div></div>
      <p class="fp-note">${m[0] === 'big' ? 'A big market: the owner spends freely.' : m[0] === 'small' ? 'A small market: the owner watches every dollar.' : 'A mid-size market: the owner spends close to the cap.'}${adj > 0 ? ` Contending, so he will go ${$M(adj)} higher.` : adj < 0 ? ` Rebuilding, so he wants ${$M(-adj)} less.` : ''}</p></div>`;
  }
  function financeCard(t, full) {
    const f = t ? simQ('financeView', state, t.id) : null;
    if (!f) return '';
    const mine = t.id === state.player.teamId && !(kMine() || {}).exact, $T = k => mine ? '~$' + Math.round(k / 1000) + 'M' : $M(k);   // v35
    const S = f.season, row = c => `<tr class="${c.isMe ? 'me' : ''} ${c.end === S ? 'exp' : ''}"><td class="l">${esc(c.isMe ? 'You' : c.name)}${c.rookie ? ' <span class="tag mini">ROOKIE</span>' : ''}${c.opt ? ` <span class="tag mini">${c.opt === 'P' ? 'PLAYER OPT' : 'TEAM OPT'}</span>` : ''}${c.req ? ' <span class="tag mini coral">WANTS OUT</span>' : ''}</td><td class="n">${c.ovr}</td><td class="n g">${c.isMe ? esc(kShort(kMine())) : $M(c.amt)}</td><td class="n">${c.yrs}</td></tr>`;
    const list = full ? f.contracts : f.contracts.slice(0, 5);
    return `<div class="card fo-pay" style="--tc:${t.primary}"><small class="co-lab">${ico('coin', 'sm')} PAYROLL · SEASON ${S} (${yr(S)})</small>
      <div class="fp-head"><b>${$T(f.payroll)}</b><span class="tag ${TIER_CLS[f.tier]}">${esc(f.tierInfo.short)}</span></div>
      ${payBar(f)}
      <div class="fp-facts"><div><b>${f.space >= 0 ? $T(f.space) : '−' + $T(-f.space)}</b><small>${f.space >= 0 ? 'CAP SPACE' : 'OVER THE CAP'}</small></div>
        <div><b>${$T(f.nextPayroll)}</b><small>NEXT SEASON</small></div><div><b>${f.roster}/${f.rosterMax}</b><small>ROSTER</small></div></div>
      ${f.tier ? `<ul class="fp-rules">${f.tierInfo.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
      ${f.champ >= 0.02 ? `<p class="fp-note">Title odds about ${Math.round(f.champ * 100)}%</p>` : ''}
      <table class="tbl ct-tbl"><thead><tr><th class="l">CONTRACT</th><th>OVR</th><th>PER YR</th><th>YRS</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table>
      ${!full && f.contracts.length > 5 ? `<p class="dim sm">+${f.contracts.length - 5} more contracts</p>` : ''}
      ${f.expiring.length ? `<p class="fp-note"><b>Expiring after this season:</b> ${f.expiring.map(c => esc(c.isMe ? 'you' : c.name + (c.stay ? ' (' + c.stay + ')' : ''))).join(', ')}</p>` : ''}
      ${f.dead.length ? `<p class="fp-note"><b>Dead money ${$M(f.deadTotal)}:</b> ${f.dead.map(d => esc(d.name) + ' ' + $M(d.amt) + ' through ' + yr(d.end)).join(', ')}</p>` : ''}
      <p class="fp-note"><b>First-round picks:</b> ${f.picks.length ? f.picks.map(p => yr(p.s) + (p.own ? '' : ' (from ' + esc((teamById(p.orig) || {}).abbr || '?') + ')')).join(', ') : 'none'}${f.picksOut.length ? ' · traded away: ' + f.picksOut.map(p => yr(p.s) + ' to ' + esc((teamById(p.to) || {}).abbr || '?')).join(', ') : ''}</p>
    </div>`;
  }
  // you and the two people who run your career: the coach (minutes, trust) and the GM (contracts, trades)
  // the same reason twice in a season is one line with a count, not a wall of repeats
  function relLog(log) {
    const out = [];
    log.forEach(e => { const o = out.find(x => x.w === e.w && x.why === e.why && x.s === e.s); if (o) { o.n++; o.d = Math.round((o.d + e.d) * 10) / 10; } else out.push(Object.assign({ n: 1 }, e)); });
    return out;
  }
  function relCard() {
    const r = simQ('relView', state);
    if (!r) return '';
    const shot = r.clutch >= 1 ? 'Draws up the last shot for you' : r.clutch >= 0.85 ? 'Usually calls your number late' : 'Often goes elsewhere for the last shot';
    return `<div class="card fo-rel"><small class="co-lab">${glyph('star', '#9d97c9')} YOUR RELATIONSHIPS</small>
      ${relMeter('COACH', r.coach.v, r.coach.word, r.coach.name)}
      <p class="rel-fx">Role: <b>${esc(r.role)}</b> · ${r.minutes > 0 ? '+' + r.minutes + ' min a night' : r.minutes < 0 ? r.minutes + ' min a night' : 'normal minutes'} · ${esc(shot)}</p>
      ${relMeter('GM', r.gm.v, r.gm.word, r.gm.name)}
      <p class="rel-fx">The GM decides your contract offers, how patient he is in talks, and whether you get traded.</p>
      ${r.log.length ? `<div class="rel-log">${relLog(r.log).map(e => `<div><i class="${e.d >= 0 ? 'up' : 'dn'}">${e.d >= 0 ? '+' : '−'}${Math.abs(e.d)}</i><span>${e.w === 'gm' ? 'GM' : 'Coach'}: ${esc(e.why)}${e.n > 1 ? ` <em>×${e.n}</em>` : ''}</span><small>S${e.s}</small></div>`).join('')}</div>` : '<p class="dim sm">Relationships move with what you do: games, practice, contract talks, trade requests.</p>'}
      ${r.tradeReq && r.tradeReq.s === state.season ? `<p class="rel-fx coral">You asked for a trade. ${esc(r.tradeReq.line)}</p>` : ''}
    </div>`;
  }
  function contractCard() {
    const c = simQ('myContract', state);
    const kn = kMine();
    if (!c) { const ct = state.player.contract || {}; return `<div class="card contract">${ico('contract', 'lg')}<div><div class="it-name">${esc(teamName(myTeam()))}</div><div class="dim">${kShort(kn)} / season · ${ct.years || 0} yr${ct.years === 1 ? '' : 's'} left</div></div></div>`; }
    const ag = agentNow();
    const req = state.player.tradeReq && state.player.tradeReq.s === state.season;
    return `<div class="card contract fo-ct">${ico('contract', 'lg')}<div class="fc-mid"><div class="it-name">${esc(teamName(c.team || myTeam()))}${c.rookie ? ' <span class="tag mini">ROOKIE DEAL</span>' : ''}${c.opt ? ` <span class="tag mini">${c.opt === 'P' ? 'PLAYER OPTION' : 'TEAM OPTION'}</span>` : ''}</div>
      <div class="fc-amt"><b>${kBig(kn)}</b><span>a season · ${c.yrs} yr${c.yrs === 1 ? '' : 's'} left · through ${yr(c.end)}</span></div>
      <div class="k-note">${kn && kn.exact ? `${ico('check', 'sm')} ${ag ? esc(ag.name) + ' knows your deal to the dollar.' : 'Exact.'}` : kn && kn.lo != null ? `You don't really remember. <button class="lnk" data-act="cityGo" data-arg="agency">An agent could tell you.</button>` : kn ? `${esc(ag ? ag.name.split(' ')[0] + '\'s' : 'Your agent\'s')} safe bet. Definitely can't go over ${esc(usd(kn.ceil))}.` : ''}</div>
      <div class="dim sm">${ico('cash', 'sm')} paid at the end of the season · market value ${$M(c.market)} · coach's role: ${esc(c.role)}</div>
      <div class="dim sm">${c.exp} season${c.exp === 1 ? '' : 's'} in the league: your max is ${$M(c.max)} (${esc(c.maxLabel)})${c.next6 > 0 ? `, ${$M(50000)} after ${c.next6} more` : c.next10 > 0 ? `, ${$M(60000)} after ${c.next10} more` : ''}</div>
      ${state.phase !== 'offseason' ? `<button class="btn sm ${req || c.tradeLock ? 'off' : 'danger'} fc-req" data-act="tradeReq">${req ? 'TRADE REQUESTED' : c.tradeLock ? 'TRADE REQUESTS OPEN AFTER 1 SEASON' : 'REQUEST A TRADE'}</button>` : ''}</div></div>`;
  }
  function extCard() {
    const e = simQ('extView', state);
    if (!e) return '';
    if (e.none) return `<div class="card fo-ext none"><small class="co-lab">${ico('contract', 'sm')} CONTRACT</small><p>No extension offer from the ${esc(e.team.name)}. ${esc(e.why)} You'll talk this summer.</p></div>`;
    return `<div class="card fo-ext"><small class="co-lab">${ico('contract', 'sm')} EXTENSION OFFER · ${esc(e.gm.name)}</small>
      <p>Your deal ends after this season. The ${esc(e.team.name)} want to lock you up now.</p>
      <div class="of-deal"><div><b>${kBig(kExt(e))}</b><small>PER SEASON</small></div><div><b>${e.yrs}</b><small>SEASONS</small></div><div><b>${esc(kTot(kExt(e), e.yrs))}</b><small>TOTAL</small></div></div>
      ${e.mood ? `<p class="fo-line">${esc(e.mood === 'annoyed' || e.mood === 'angry' ? 'He did not love that counter.' : e.mood === 'open' ? 'He moved a little.' : '')}</p>` : ''}
      <div class="row3"><button class="btn sm" data-act="extNo">DECLINE</button><button class="btn sm teal" data-act="extCtr">${agentNow() ? 'AGENT: NEGOTIATE' : 'COUNTER'}</button><button class="btn sm gold" data-act="extOk">SIGN IT</button></div></div>`;
  }
  // v117: loyalty (loyalty.js), on every player card and on your CAREER page
  const loyCol = v => v >= 68 ? '#2ec4b6' : v >= 46 ? '#ffd23f' : '#ff5a4e';
  const loyBar = L => `<div class="loy-top"><small>LOYALTY</small><span class="bar"><i style="width:${L.v}%;--c:${loyCol(L.v)}"></i></span><b style="color:${loyCol(L.v)}">${esc(L.word)}</b></div>`;
  function pcLoy(x) {
    if (x.raw.hof) return '';
    const L = simQ('loyaltyView', state, x.isMe ? 'me' : x.raw.id); if (!L) return '';
    const tags = [L.req ? '<span class="tag coral">WANTS OUT</span>' : '', L.disc ? `<span class="tag teal">TOOK ${L.disc}% LESS TO STAY</span>` : '', L.cut ? `<span class="tag teal">TOOK ${L.cut}% LESS TO WIN</span>` : '',
      ...(L.wants || []).map(w => `<span class="tag">WANTS: ${esc(w.toUpperCase())}</span>`),
      L.idol ? `<span class="tag loy-home">${L.idol.team ? `<img class="logo xs" src="${logoURL(L.idol.team)}" alt="">` : ''}FAVORITE PLAYER: ${esc(L.idol.name.toUpperCase())}</span>` : '',
      ...(L.home || []).map(t => `<span class="tag loy-home"><img class="logo xs" src="${logoURL(t)}" alt="">${esc(t.name.toUpperCase())}: HOME STATE</span>`)].join('');
    return `<div class="pc-loy">${loyBar(L)}<p>${esc(L.line)}</p>${tags ? `<div class="loy-tags">${tags}</div>` : ''}</div>`;
  }
  function loyaltyCard() {
    const L = simQ('loyaltyView', state, 'me'); if (!L) return '';
    return `<div class="card fo-rel loy-card"><small class="co-lab">${glyph('star', '#9d97c9')} YOUR LOYALTY</small>${loyBar(L)}
      <p class="rel-fx">${esc(L.line)}</p>
      ${L.log.length ? `<div class="rel-log">${L.log.map(e => `<div><i class="${e.d > 0 ? 'up' : 'dn'}">${e.d > 0 ? '+' : '−'}${Math.abs(e.d)}</i><span>${esc(e.why)}</span><small>S${e.s}</small></div>`).join('')}</div>`
        : '<p class="dim sm">It moves with what you do. Seasons with one team, extensions, re-signing and titles raise it. Asking for a trade, testing the market and leaving lower it.</p>'}</div>`;
  }
  // a player card's business side: contract and both relationships (every player in the league has them)
  function pcFront(x) {
    if (!FOc()) return '';
    let ct = null, rc = null, rg = null;
    if (x.isMe) { const c = simQ('myContract', state), r = simQ('relView', state); if (c) ct = { amt: c.amt, yrs: c.yrs, rookie: c.rookie, k: kMine() }; if (r) { rc = r.coach.v; rg = r.gm.v; } }
    else { ct = simQ('playerContract', state, x.raw.id); rc = x.raw.cr; rg = x.raw.gr; }
    if (!ct && rc == null) return '';
    return `<div class="pc-front">${ct ? `<div class="pcf-ct"><small>CONTRACT</small><b>${ct.k ? esc(kShort(ct.k)) : $M(ct.amt)}</b><span>${ct.yrs ? ct.yrs + ' yr' + (ct.yrs === 1 ? '' : 's') + ' left' : 'expiring'}${ct.rookie ? ' · rookie deal' : ''}</span></div>` : ''}
      ${rc != null ? relMeter('COACH', Math.round(rc)) : ''}${rg != null ? relMeter('GM', Math.round(rg)) : ''}</div>`;
  }
  function movesList(list, n) {
    const K = { trade: 'TRADE', sign: 'SIGN', resign: 'RE-SIGN', waive: 'WAIVE', draft: 'DRAFT', ext: 'EXTEND', talks: 'TALKS', fire: 'GM', opt: 'OPTION', req: 'REQUEST' };
    return (list || []).slice(0, n || 40).map(e => `<div class="mv k-${esc(e.k)}"><span class="tag mini">${K[e.k] || esc(e.k).toUpperCase()}</span><span class="mv-t">${(e.t || []).map(id => { const t = teamById(id); return t ? `<img class="logo xs" src="${logoURL(t)}" alt="">` : ''; }).join('')}${esc(e.txt.replace(/^TRADE: /, ''))}</span><small>${e.ph === 'off' ? 'S' + e.s + ' summer' : 'S' + e.s}</small></div>`).join('');
  }

  // ------------------------------------------------------------------ audio (WebAudio blips, created after first tap)
  const Snd = {
    ctx: null, muted: store.get('hr_mute') === '1',
    init() {
      const M = window.HR && window.HR.Music;
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); if (M) M.kick(); return; }
      try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); } catch (e) { this.ctx = null; }
      if (M && this.ctx) { M.mute(this.muted); M.init(this.ctx); M.kick(); }   // v23: the music starts with the first tap
    },
    tone(f, dur, type, vol, slide, delay) {
      const c = this.ctx; if (!c || this.muted) return;
      const t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + dur);
      g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
    },
    noise(dur, vol, freq) {
      const c = this.ctx; if (!c || this.muted) return;
      const b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      f.type = 'bandpass'; f.frequency.value = freq || 2000; g.gain.value = vol || 0.08;
      s.buffer = b; s.connect(f); f.connect(g); g.connect(c.destination); s.start();
    },
    // the commissioner's voice: one short low blip per letter, a touch higher on the words he leans on
    voice(bold, base, jit) { try { jit = jit == null ? 0.1 : jit; const f = (base || 208) * (bold ? 1.26 : 1) * (1 - jit / 2 + Math.random() * jit); const k = this.vk == null ? 1 : this.vk; if (k > 0.03) this.tone(f, 0.055, 'square', (bold ? 0.034 : 0.027) * k, -f * 0.2); } catch (e) { /* audio is optional */ } },
    play(n) {
      try {
        const CS = window.HR && window.HR.CourtSound; if (CS && this.ctx && !this.muted && CS.takes(n)) return;   // v124 in a live game the real sound plays instead
        if (n === 'tap') this.tone(740, 0.035, 'square', 0.03);
        else if (n === 'tick') this.tone(520, 0.02, 'square', 0.02);
        else if (n === 'swish') { this.noise(0.3, 0.12, 3000); this.tone(1175, 0.09, 'triangle', 0.04, 0, 0.12); }
        else if (n === 'buzzer') this.tone(160, 0.6, 'sawtooth', 0.05);
        else if (n === 'coin') { this.tone(988, 0.06, 'square', 0.04); this.tone(1319, 0.14, 'square', 0.04, 0, 0.06); }
        else if (n === 'perfect') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.09, 'square', 0.04, 0, i * 0.05));
        else if (n === 'bad') this.tone(220, 0.2, 'square', 0.04, -100);
        else if (n === 'whistle') { this.tone(2300, 0.3, 'sine', 0.04); this.tone(2450, 0.3, 'sine', 0.025); }
        else if (n === 'alert') { this.tone(660, 0.06, 'square', 0.035); this.tone(880, 0.08, 'square', 0.035, 0, 0.07); }
        else if (n === 'cheer') this.noise(0.7, 0.07, 900);
        else if (n === 'whoosh') this.noise(0.3, 0.07, 1100);
        else if (n === 'thud') { this.tone(96, 0.2, 'sine', 0.14, -40); this.noise(0.09, 0.07, 260); }
        else if (n === 'shimmer') [1319, 1568, 2093, 2637, 3136].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.028, 0, i * 0.07));
        else if (n === 'whiteout') { this.tone(196, 3.2, 'sine', 0.035, 700); this.tone(392, 3.2, 'triangle', 0.02, 1300, 0.4); this.tone(784, 2.6, 'sine', 0.014, 1500, 1.0); this.noise(3.2, 0.03, 2400); }
        else if (n === 'sting') { this.tone(98, 2.6, 'sawtooth', 0.022, 30); this.tone(196, 2.4, 'triangle', 0.035); this.tone(294, 2.0, 'triangle', 0.03, 0, 0.5); this.tone(392, 1.8, 'triangle', 0.03, 0, 1.0); this.tone(587, 1.6, 'triangle', 0.026, 0, 1.5); this.noise(1.6, 0.03, 700); }
      } catch (e) { /* audio is optional */ }
    },
  };

  // ------------------------------------------------------------------ fx
  function setMode(m) {
    document.body.classList.remove('mode-title', 'mode-hub', 'mode-game', 'mode-office', 'creating', 'building');
    document.body.classList.add('mode-' + m);
    if (m !== 'game') document.body.classList.remove('mc-on', 'mom-on');   // v50: the full-court MyCareer view is only for a live game
    if (m !== 'hub') { document.body.removeAttribute('data-hub'); hubLeave(); }
    // v23: the music follows the screen. Draft night (and the flashback inside it) picks its own songs.
    if (!tutMus && !document.body.classList.contains('draftnight')) music(m === 'title' ? 'title' : m === 'game' ? null : 'menu');
  }
  // v23 (Shine): music. title, draft, menu (also the normal origin), liga, chosen; the Dynamite tip-off opener is a sting
  const Mus = () => (window.HR && window.HR.Music) || null;
  let tutMus = false;   // the origin flashback keeps the origin's song while it borrows the live game
  function music(name) { const M = Mus(); if (!M) return; M.mute(Snd.muted); M.want(name); }
  const ORIGIN_SONG = { normal: 'menu', c_liga: 'liga', c_chosen: 'chosen' };
  function retrigger(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function shake(big) { if (!reduced) retrigger(app, big ? 'shake-big' : 'shake'); }
  function flash(color) {
    const f = document.createElement('div'); f.className = 'flash'; f.style.background = color || '#fff';
    app.appendChild(f); setTimeout(() => f.remove(), 400);
  }
  function toast(text, kind) {
    $$('.toast', app).forEach(t => t.remove());
    const t = document.createElement('div'); t.className = 'toast ' + (kind || '');
    t.textContent = text; app.appendChild(t); setTimeout(() => t.remove(), 2600);
  }
  function bigText(text, cls, ms) {
    const b = document.createElement('div'); b.className = 'bigtxt ' + (cls || ''); b.textContent = text;
    app.appendChild(b); setTimeout(() => b.remove(), ms || 1300);
  }
  // two-line pop-up: small label over a big (possibly long) name
  function bigText2(label, text, cls, ms) {
    const b = document.createElement('div'); b.className = 'bigtxt arch-pop ' + (cls || '');
    const s1 = document.createElement('small'), s2 = document.createElement('span');
    s1.textContent = label; s2.textContent = text; b.append(s1, s2);
    app.appendChild(b); setTimeout(() => b.remove(), ms || 1800);
  }
  function countUp(el, to, ms, from, fmt) {
    if (!el) return; fmt = fmt || (v => String(v)); from = from || 0;
    if (reduced || dbgFast) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / (ms || 800)), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function runCounts(root) {
    $$('[data-count]', root).forEach((el, i) => {
      const fmt = el.dataset.fmt === 'money' ? money : el.dataset.fmt === 'usdplus' ? (v => '+' + usdS(v)) : el.dataset.fmt === 'plus' ? (v => '+' + v) : el.dataset.fmt === 'dec' ? (v => (v / 10).toFixed(1)) : null;
      countUp(el, +el.dataset.count, 700 + i * 120, +(el.dataset.from || 0), fmt);
    });
  }
  // in-page modal: resolves with the pressed button's value (null on backdrop tap when cancellable)
  function modal(opts) {
    return new Promise(res => {
      const bg = document.createElement('div'); bg.className = 'modal-bg' + (opts.bg ? ' ' + opts.bg : '');
      bg.innerHTML = `<div class="modal ${opts.cls || ''}">${opts.title ? `<div class="m-title">${esc(opts.title)}</div>` : ''}
        <div class="m-scroll">${opts.html || `<div class="m-body">${esc(opts.body || '')}</div>`}</div>
        <div class="m-btns">${(opts.buttons || [{ label: 'OK', value: true, cls: 'gold' }]).map((b, i) =>
          `<button class="btn ${b.cls || ''}" data-mi="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
      const close = v => { bg.classList.add('out'); setTimeout(() => bg.remove(), 150); res(v); };
      bg.addEventListener('click', e => {
        const b = e.target.closest('[data-mi]');
        if (b) { Snd.play('tap'); close((opts.buttons || [{ value: true }])[+b.dataset.mi].value); return; }
        const p = e.target.closest('[data-pick]');
        if (p) { Snd.play('tap'); close(p.dataset.pick); return; }
        if (e.target === bg && opts.cancel !== false) close(null);
      });
      app.appendChild(bg);
    });
  }
  function show(html, cls) { ui.innerHTML = `<div class="scr ${cls}">${html}</div>`; const r = ui.firstChild; runCounts(r); return r; }

  // ------------------------------------------------------------------ TITLE + CREATE
  const HEADBANDS = [null, '#ff5a4e', '#ffd23f', '#2ec4b6', '#f4f1ff', '#14122b'];
  const SHOES = ['#f4f1ff', '#14122b', '#ff5a4e', '#ffd23f', '#2ec4b6', '#d9893b'];
  const PREVIEW_TEAM = { primary: '#ff5a4e', secondary: '#f4f1ff' };
  const NAMES = ['Dre', 'Kofi', 'Mateo', 'Jalen', 'Ren', 'Theo', 'Malik', 'Nico', 'Zion', 'Ezra', 'Kai', 'Omar'];
  const POS_BODY = { PG: [74, 185], SG: [77, 200], SF: [79, 215], PF: [81, 235], C: [84, 255] };
  function bodyFor(pos) { const b = POS_BODY[pos] || [78, 210], h = clamp(b[0] + rint(3) - 1, H_MIN, H_MAX); return { heightIn: h, weightLb: clamp(b[1] + (rint(5) - 2) * 5, W_MIN, W_MAX), wingspanIn: h + WS_DEF }; }
  // one body change; a new height keeps the ape index (wingspan − height), clamped to the wingspan range
  function setBody(L, key, v) {
    if (key === 'heightIn') { const a = apeOf(L); L.heightIn = clamp(Math.round(+v || 78), H_MIN, H_MAX); const r = wsRange(L.heightIn); L.wingspanIn = clamp(L.heightIn + a, r[0], r[1]); }
    else if (key === 'weightLb') L.weightLb = clamp(Math.round(+v || 210), W_MIN, W_MAX);
    else if (key === 'wingspanIn') { const r = wsRange(L.heightIn); L.wingspanIn = clamp(Math.round(+v || 0) || (L.heightIn || 78) + WS_DEF, r[0], r[1]); }
  }
  // ---- v5: what the body does to each rating. HR.Sim.bodyEffects(look, pos) when present, else capFor(look) minus
  // capFor of a neutral 6'6" 210 lb +4 body at the same position (so only the body shows, not the position).
  const NEUTRAL_BODY = { heightIn: 78, weightLb: 210, wingspanIn: 82 };
  function bodyFx(look, pos) {
    const keys = AK(), L = Object.assign({}, look, { wingspanIn: wsOf(look) }), out = {};
    const e = simQ('bodyEffects', L, pos);
    if (e && typeof e === 'object' && keys.some(k => e[k] != null && isFinite(+e[k]))) { keys.forEach(k => { out[k] = e[k] != null && isFinite(+e[k]) ? Math.round(+e[k]) : 0; }); return out; }
    const N = Object.assign({}, L, NEUTRAL_BODY);
    let any = false;
    keys.forEach(k => {
      const a = simQ('capFor', L, k, pos), b = simQ('capFor', N, k, pos);
      if (a != null && b != null && isFinite(+a) && isFinite(+b)) { out[k] = Math.round(+a - +b); any = true; } else out[k] = 0;
    });
    return any ? out : null;
  }
  const fxChip = n => n >= 2 ? `<i class="bfx up ${n >= 6 ? 'big' : ''}">+${n}</i>` : n <= -2 ? `<i class="bfx dn ${n <= -6 ? 'big' : ''}">-${-n}</i>` : '';
  // the body's most distinctive trait, in one short line (wingspan vs +4, height vs the position's norm, weight vs the height's norm)
  const typW = h => 213 + (h - 78) * 7;   // typical weight for a height (matches the sim's norm: 6'6" 213)
  function bodyHint(look, pos) {
    look = look || {};
    const h = Math.round(+look.heightIn || 78), w = +look.weightLb || typW(h), a = apeOf(look), P = pos || 'player';
    const c = [['ape', (a - WS_DEF) / 2.5], ['ht', (h - (POS_BODY[pos] || [78])[0]) / 2.5], ['wt', (w - typW(h)) / 15]]
      .sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0];
    if (Math.abs(c[1]) < 0.8) return { k: 'even', head: `Balanced ${P} frame`, text: 'no big body edges either way' };
    const up = c[1] > 0, T = {
      ape: up ? (a >= 9 ? ['Huge wingspan', 'elite D and blocks, shakier jumper'] : ['Long arms', 'better defence & blocks, worse jumper']) : ['Short arms', 'purer jumper, weaker D and blocks'],
      ht: up ? [`Tall for a ${P}`, 'boards and paint, slower handle'] : [`Small for a ${P}`, 'quicker hands, weaker inside'],
      wt: up ? ['Heavy build', 'power inside, less quickness'] : ['Light frame', 'quick feet and hands, weaker inside'],
    }[c[0]];
    return { k: c[0] + (up ? 'p' : 'm'), head: T[0], text: T[1] };
  }
  const hintHTML = (look, pos) => { const b = bodyHint(look, pos); return `<b>${esc(b.head)}:</b> <span>${esc(b.text)}</span>`; };
  function newDraft() {
    const S = spr('SKINS', SKIN_FB), H = spr('HAIRS', ['buzz']).filter(h => h !== 'thinning'), C = spr('HAIR_COLORS', ['#1a1a1a']), pos = pick(['PG', 'SG', 'SF', 'PF', 'C']);
    const fh = Math.random() < 0.5 ? 'none' : pick(['stubble', 'mustache', 'goatee', 'chin', 'chinstrap', 'short', 'full']);
    return { name: '', number: rint(100), position: pos,
      look: Object.assign({ skin: rint(S.length), hair: pick(H), hairColor: pick(C), headband: Math.random() < 0.4 ? pick(HEADBANDS.slice(1)) : null, shoes: pick(SHOES), beard: !['none', 'stubble', 'mustache', 'chin'].includes(fh), fh, head: rint(6), nose: rint(4) }, bodyFor(pos)) };
  }
  const draftKit = () => kitOf(PREVIEW_TEAM, draft.number);

  function goTitle() {
    G = null; setMode('title'); draft = draft || newDraft(); arrivalWarmDrop();
    scene('setScene', 'title', { look: draft.look, kit: draftKit() });
    scene('setPose', 'dribble');
    show(`<div class="title-logo"><div class="tl-1">HARDWOOD</div><div class="tl-2">RIVALS</div><div class="tl-sub">A BASKETBALL CAREER</div></div>
      <button class="tap-start" data-act="openDraft"><span>TAP TO START</span></button>
      <div class="title-modes"><button class="btn teal" data-act="exh">EXHIBITION</button><button class="btn gold" data-act="cmGo">COMMISSIONER</button></div>
      <button class="btn sm mv-in" data-act="moveIn">LOAD CAREER</button>
      <div class="title-foot">v0.2 · ORIGINAL PROTOTYPE</div>`, 'title');
  }
  function swatches(group, list, cur, isNull) {
    return list.map((c, i) => `<button class="sw ${c === cur ? 'on' : ''} ${c == null ? 'none' : ''}" data-act="${group}" data-arg="${i}" style="--sw:${c || 'transparent'}" aria-label="${group} ${i}">${c == null && isNull ? '<s></s>' : ''}</button>`).join('');
  }
  function bodyRow(id, label, min, max, step) {
    return `<div class="bodyrow"><div class="br-lab"><label class="lab">${label}</label><b id="cr-${id}v"></b><small id="cr-${id}s"></small></div>
      <button class="btn sq" data-act="${id}" data-arg="-${step}" aria-label="${label} down">−</button>
      <input type="range" class="rng" id="cr-${id}" min="${min}" max="${max}" step="${step}" aria-label="${label}">
      <button class="btn sq" data-act="${id}" data-arg="${step}" aria-label="${label} up">+</button></div>`;
  }
  // v115 (looks.js): the rest of a look, as steppers. Used by the creator and by the barber on the PLAYER tab.
  const LKS = () => window.HR.Looks;
  const LK_COL = { w: 'White', k: 'Black', p: 'Team', s: 'Accent' }, LK_GEAR = { sl: ['1w', '1k', '1p', '2w', '2k', '2p', '3w', '3k', '3p'], el: ['1k', '1w', '2k', '2w', '3k'], wr: ['3w', '3k', '3p', '1w', '2w', '1k', '2k'], tp: ['1w', '2w', '3w'], ls: ['1k', '1w', '1p', '2k', '2w', '2p', '3k', '3w'], kn: ['1k', '1w', '2k', '2w', '3k', '3w'], hs: ['3w'], gg: ['3w', '3k', '3s'] };
  function lookOpts(k) {
    const N = LKS().NAMES;
    if (k === 'hair') return Object.keys(LKS().CUTS).filter(h => h !== 'thinning').map(h => [h, N.hair[h]]);
    if (k === 'fh') return LKS().FACES.map(f => [f, N.fh[f]]);
    if (k === 'dye') return [[0, 'Let it show'], [1, 'Dyed']];
    if (k.startsWith('g_')) { const g = k.slice(2), side = g === 'gg' || g === 'hs' ? { 3: '' } : { 1: 'Right', 2: 'Left', 3: 'Both' };
      return [['', 'None']].concat(LK_GEAR[g].map(q => [g + q, [side[q[0]], g === 'tp' ? '' : g === 'hs' ? 'On' : LK_COL[q[1]]].filter(Boolean).join(' · ')])); }
    return N[k].map((n, i) => [i, n]);
  }
  function lookVal(L, k) { return k === 'fh' ? L.fh || (L.beard ? 'full' : 'none') : k === 'hair' ? L.hair : k.startsWith('g_') ? LKS().parse(L.gear)[k.slice(2)] || '' : L[k] | 0; }
  function lookName(L, k) { const v = lookVal(L, k), o = lookOpts(k).find(q => q[0] === v); return o ? o[1] : k === 'hair' ? String(v) : 'Custom'; }
  function lookRow(L, k, lab) {
    return `<div class="lk-row"><label class="lab">${lab}</label><div class="stepper wide"><button class="btn sq" data-act="lk" data-arg="${k}:-1" aria-label="${lab} back">${glyph('arrowL')}</button><b data-lk="${k}">${esc(lookName(L, k))}</b><button class="btn sq" data-act="lk" data-arg="${k}:1" aria-label="${lab} next">${glyph('arrowR')}</button></div></div>`;
  }
  function lookRows(L, where) {
    if (!LKS()) return '';
    const G = LKS().NAMES.gear, face = [['fh', 'FACIAL HAIR'], ['head', 'HEAD SHAPE'], ['nose', 'NOSE'], ['tat', 'TATTOOS']], gear = LKS().GK.map(k => ['g_' + k, G[k].toUpperCase()]);
    return `<div class="lk-grid">${(where === 'barber' ? [['hair', 'HAIR']] : []).concat(face, where === 'barber' && L.age > 0 ? [['dye', 'GREY HAIR']] : []).map(r => lookRow(L, r[0], r[1])).join('')}</div>
      <details class="lk-gear" ${where === 'barber' ? 'open' : ''}><summary>GAME GEAR</summary><div class="lk-grid">${[['hbs', 'HEADBAND STYLE']].concat(gear).map(r => lookRow(L, r[0], r[1])).join('')}</div></details>`;
  }
  function lookStep(L, k, d) {
    const o = lookOpts(k), i = o.findIndex(q => q[0] === lookVal(L, k)), v = o[(i + d + o.length) % o.length][0];
    LKS().restyle(L, k.startsWith('g_') ? { gear: { [k.slice(2)]: v } } : { [k]: v });
  }
  function lookNames(L, root) { if (LKS()) $$('[data-lk]', root).forEach(b => { b.textContent = lookName(L, b.dataset.lk); }); }
  // the barber: your own look, any time in your career. Nothing is kept until DONE.
  let barb = null;
  function barberDraw() {
    const m = $('.modal.barber', app); if (!m || !barb) return;
    $('.bb-pf', m).src = portraitURL(barb, myKit()); $('.bb-fig', m).innerHTML = bodyImg(barb, myKit(), 2); lookNames(barb, m);
    const C = spr('HAIR_COLORS', []), on = { hc: C.indexOf(barb.hairColor), hb: HEADBANDS.indexOf(barb.headband) };
    $$('[data-bb]', m).forEach(b => b.classList.toggle('on', on[b.dataset.bb] === +b.dataset.i));
  }
  async function openBarber() {
    const p = state.player; barb = Object.assign({}, p.look);
    const sw = (g, list) => `<div class="sws">${list.map((c, i) => `<button class="sw ${c == null ? 'none' : ''}" data-act="bb" data-bb="${g}" data-i="${i}" data-arg="${g}:${i}" style="--sw:${c || 'transparent'}" aria-label="${g === 'hc' ? 'Hair colour' : 'Headband'} ${i + 1}">${c == null ? '<s></s>' : ''}</button>`).join('')}</div>`;
    const r = modal({ title: 'BARBER & GEAR', cls: 'barber', html: `<div class="bb-top"><img class="pf big bb-pf" alt=""><div class="bb-fig"></div></div>
      ${lookRows(barb, 'barber')}
      <label class="lab">HAIR COLOUR</label>${sw('hc', spr('HAIR_COLORS', []))}<label class="lab">HEADBAND</label>${sw('hb', HEADBANDS)}`,
      buttons: [{ label: 'CANCEL', value: false }, { label: 'DONE', value: true, cls: 'gold' }] });
    barberDraw();
    const ok = await r, L = barb; barb = null; if (!ok) return;
    p.look = L; LKS().mine(p); save(); renderTop(); renderTab(true); toast('Looking sharp');
  }
  function lookAct(arg) {
    const [k, d] = arg.split(':');
    if (barb) { lookStep(barb, k, +d); barberDraw(); } else if (draft) { lookStep(draft.look, k, +d); refreshCreate(); }
  }
  function barbSwatch(arg) {
    if (!barb) return; const [g, i] = arg.split(':');
    LKS().restyle(barb, g === 'hc' ? { hairColor: spr('HAIR_COLORS', [])[+i] } : { headband: HEADBANDS[+i] || 'none' }); barberDraw();
  }
  // v12: the creator's markup, shared by the old create screen and draft night (which shows one group at a time)
  function createMarkup() {
    const S = spr('SKINS', SKIN_FB), C = spr('HAIR_COLORS', ['#1a1a1a']);
    return `<div class="create" id="create">
        <div class="cr-steps" role="tablist">
          <button class="btn cr-st" data-act="crStep" data-arg="look" id="cs-look" role="tab"><i>1</i><span>BODY &amp; LOOK</span></button>
          <button class="btn cr-st" data-act="crStep" data-arg="build" id="cs-build" role="tab"><i>2</i><span>BUILD</span><em id="cs-pts"></em></button>
        </div>
        <div class="cr-page cr-look">
        <div class="cg-name">
        <div class="cr-head">
          <img class="pf big" id="cr-pf" src="" alt="">
          <div class="cr-name"><label class="lab">NAME</label><input id="cr-name" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Your name" value="${esc(draft.name)}"></div>
          <button class="btn ibtn" data-act="dice" aria-label="Randomize">${glyph('dice', '#ffd23f')}</button>
        </div>
        </div>
        <div class="cg-body">
        <label class="lab">POSITION</label>
        <div class="seg" data-group="pos">${['PG', 'SG', 'SF', 'PF', 'C'].map(p => `<button class="btn seg-b" data-act="pos" data-arg="${p}">${p}</button>`).join('')}</div>
        <div class="cr-body">${bodyRow('ht', 'HEIGHT', H_MIN, H_MAX, 1)}${bodyRow('wt', 'WEIGHT', W_MIN, W_MAX, 5)}${bodyRow('ws', 'WINGSPAN', H_MIN + WS_LO, H_MIN + WS_HI, 1)}</div>
        <label class="lab">BODY TYPE</label>
        <div class="seg btype" data-group="btype">${BODY_TYPES.map(b => `<button class="btn seg-b" data-act="btype" data-arg="${b}">${BODY_LAB[b]}</button>`).join('')}</div>
        <div class="cr-phys" id="cr-phys"></div>
        <p class="cr-bodynote" id="cr-bodynote"></p>
        </div>
        <div class="card cr-arch" id="cr-arch"></div>
        <div class="card cr-orig" id="cr-orig"></div>
        <div class="cg-look">
        <div class="cr-row2">
          <div><label class="lab">NUMBER</label><div class="stepper"><button class="btn sq" data-act="num" data-arg="-1">−</button><b id="cr-num">${draft.number}</b><button class="btn sq" data-act="num" data-arg="1">+</button></div></div>
          <div class="grow"><label class="lab">HAIR</label><div class="stepper wide"><button class="btn sq" data-act="hair" data-arg="-1" aria-label="Previous haircut">${glyph('arrowL')}</button><b id="cr-hair"></b><button class="btn sq" data-act="hair" data-arg="1" aria-label="Next haircut">${glyph('arrowR')}</button></div></div>
        </div>
        ${lookRows(draft.look, 'create')}
        <label class="lab">SKIN</label><div class="sws" data-group="skin">${swatches('skin', S, null)}</div>
        <label class="lab">HAIR COLOUR</label><div class="sws" data-group="hc">${swatches('hc', C, null)}</div>
        <label class="lab">HEADBAND</label><div class="sws" data-group="hb">${swatches('hb', HEADBANDS, null, true)}</div>
        <label class="lab">SHOES</label><div class="sws" data-group="shoe">${swatches('shoe', SHOES, null)}</div>
        </div>
        </div>
        <div class="cr-page cr-build" id="cr-build"></div>
        <div class="cr-go" id="cr-go"></div>
      </div>`;
  }
  function bindCreate(root) {
    const inp = $('#cr-name', root);
    inp.addEventListener('input', () => { draft.name = inp.value; if (draft.warn === 'name' && inp.value.trim()) { draft.warn = null; renderGo(); } if (draft.dn) dnNameChanged(); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    [['ht', 'heightIn'], ['wt', 'weightLb'], ['ws', 'wingspanIn']].forEach(([id, key]) => {
      const r = $('#cr-' + id, root);
      r.addEventListener('input', () => { const v = +r.value, cur = key === 'wingspanIn' ? wsOf(draft.look) : draft.look[key]; if (v !== cur) { setBody(draft.look, key, v); draft.bodySet = true; Snd.play('tick'); refreshCreate(); } });
    });
    draft.prevArch = null; draft.warn = null;
    renderBuild();
  }
  function openCreate() {
    draft = draft || newDraft();
    draft.step = draft.step || 'look';
    const root = show(`<div class="title-logo compact"><div class="tl-1">HARDWOOD</div><div class="tl-2">RIVALS</div></div>
      <div class="cr-tag" id="cr-tag"></div>${createMarkup()}`, 'title creating');
    document.body.classList.add('creating');
    bindCreate(root);
    setStep(draft.step, true);
  }
  // ================================================================== v12 DRAFT NIGHT (Shine) — v12.2 modern broadcast rework
  // A new career starts at the draft: a modern televised stage (draft.js, 3D), a camera that flies in and settles with
  // the commissioner on the left, and his card read line by line. The game stops at each blank for you to fill it in:
  // origin (an animated card reveal), measurements, archetype, then the real draft order, then your name.
  // Only the dialogue is 8-bit (typed text + voice blips); everything around it is broadcast design.
  const DN_ORG = {
    normal: { name: 'NORMAL', pre: 'ORIGIN 01', sub: 'The college route', from: 'college',
      desc: 'The traditional road. Four years of 6 a.m. lifts, packed student sections and conference tournaments. Scouts have seen every game you ever played, coaches trust you, and nobody is surprised you are here tonight. No bonuses and no baggage: whatever you become, you earned it.',
      fx: ['No bonus, no penalty', 'Drafted at 19', 'Enters the league at 60 OVR', 'Drafted where a team needs you'] },
    c_liga: { name: 'LA LIGA', pre: 'ORIGIN 02', sub: 'Made in Europe', from: 'liga',
      desc: 'You left home at 16 to fight grown men for minutes in Europe. Bus rides through the mountains, gyms so loud the floor shakes, a coach who yells in three languages. You are polished and nothing rattles you. Over here, though, nobody knows your name.',
      fx: ['+5 Composure', 'Much less fame, far fewer fans', 'Drafted at 20, usually later', 'Enters the league at 60 OVR'] },
    c_chosen: { name: 'CHOSEN ONE', pre: 'THE', sub: 'Straight from high school', from: 'hs', rare: 'LEGENDARY',
      desc: 'On magazine covers at 15. Your high school games sold out arenas and aired on national TV. The whole world has already decided you are the next face of the league. You go first overall. Every miss will be a headline.',
      fx: ['Enters the league at 70 OVR', 'Huge fame and fan base', 'Drafted 1st overall, at 18', 'THE SPOTLIGHT: pressure hits 3x harder until Composure is A'] }
  };
  const ORG_FULL = { normal: 'NORMAL', c_liga: 'LA LIGA', c_chosen: 'THE CHOSEN ONE' };
  const COLLEGES = ['Kessler State University', 'Northgate University', 'Briar Ridge University', 'Calloway State University', 'St. Ambrose University', 'Westmoor University', 'Halvorsen Tech', 'Del Mar State University', 'Ashby College', 'Redwater University'];
  const DNA = () => (window.HR && window.HR.Draft) || null;
  const DN = { res: null, typing: null, skip: false, intro: false };
  const dsleep = ms => new Promise(r => setTimeout(r, DN.skip ? Math.min(ms, 60) : ms));
  const SHIELD = `<svg viewBox="-50 -52 100 112" aria-hidden="true"><path d="M-39-50H39V12Q35 42 0 56Q-35 42-39 12Z" fill="#fff" stroke="#0b46d8" stroke-width="5"/><g fill="none" stroke="#0b46d8" stroke-width="4.2"><circle cx="0" cy="-5" r="28"/><path d="M0-33V23M-28-5H28M-24-20Q-12-5-24 10M24-20Q12-5 24 10"/></g></svg>`;
  // ---- one line of the commissioner, typed out like a classic game with his voice blipping along.
  // segs: 'text' · {b: 'bold words'} · {g: 'gold glowing text'} · {p: ms} a pause · {a: 'stage direction'} · {fx: fn}.
  // The whole line is laid out first (hidden), so words never jump to the next row while they type. The voice only
  // sounds on a letter: in a pause it is silent and the text trembles until he carries on.
  // o.hold: resolve as soon as it is typed and leave it hanging (a prompt follows); o.keep: add to what is there.
  function dnLine(segs, o) {
    o = o || {};
    return new Promise(res => {
      const el = $('#dn-txt', ui), nx = $('#dn-next', ui), box = $('#dn-say', ui); if (!el) { res(); return; }
      dnWho(o.who || DN_COMM);
      if (box) box.classList.add('on');
      if (!o.keep) el.innerHTML = '';
      el.classList.remove('wait');
      if (nx) nx.classList.remove('on');
      const ops = []; let word = null, sp = null, wd = null;
      const chars = (s, cls) => {
        for (const ch of String(s)) {
          if (ch === ' ') { el.appendChild(document.createTextNode(' ')); word = null; continue; }
          if (!word) { word = document.createElement('span'); word.className = 'w'; el.appendChild(word); wd = sp ? { k: sp.n++, n: 0 } : null; }
          const c = document.createElement('span'); c.className = 'c' + (cls ? ' ' + cls : ''); c.textContent = ch; word.appendChild(c);
          ops.push(wd ? { c, bold: !!cls, wd, ci: wd.n++ } : { c, bold: !!cls });
        }
      };
      (Array.isArray(segs) ? segs : [segs]).forEach(sg => {
        if (typeof sg === 'string') chars(sg);
        else if (sg.b) chars(sg.b, 'dn-b');
        else if (sg.g) chars(sg.g, 'dn-gold');
        else if (sg.p) ops.push({ p: sg.p });
        else if (sg.a) { const em = document.createElement('em'); em.className = 'dn-act'; em.textContent = sg.a; el.appendChild(document.createTextNode(' ')); el.appendChild(em); el.appendChild(document.createTextNode(' ')); word = null; ops.push({ show: em }); }
        else if (sg.fx) ops.push({ fx: sg.fx });
        else if (sg.v) { sp = { n: 0 }; word = null; ops.push({ v: sg.v, lead: sg.lead || 0, now: !!sg.now, quiet: !!sg.quiet, ms: sg.ms, stop: sg.stop }); }
        else if (sg.ve) { sp = null; word = null; ops.push({ ve: 1 }); }
      });
      // a recorded voice (v17): {v: id} opens a stretch that is spoken by HR.Voice instead of blipped, {ve: 1} closes
      // it (or the line ends). The letters of each word come up while that word is being said. `lead`: that many
      // words are typed first, in silence (the recording starts after them); `now`: the recording starts at once.
      // Words past the end of the recording carry on at the speaker's own pace. No recording = the old blips.
      // `quiet`: nothing is played, the stretch is only typed without blips (a number he has no recording for).
      // `ms` / `stop` (v30): the pace of the silent letters and of a stop in them (the reporter's pause for your name).
      let i = 0, n = 0, fast = false, t = 0, vs = null;
      const VO = (window.HR && window.HR.Voice) || null;
      const vStart = () => { vs.h = VO.play(vs.id); if (!vs.h) vs = null; else VO.level(Snd.vk == null ? 1 : Snd.vk); return !!vs; };
      const vDue = op => {   // when this letter is due, in seconds since the recording started
        const T = vs.h.clip.t, k = op.wd.k - vs.lead, nW = T.length / 2;
        if (k < nW) return T[k * 2] + (T[k * 2 + 1] - T[k * 2]) * (op.ci / Math.max(1, op.wd.n));
        if (vs.x0 == null) { vs.x0 = Math.max(T[T.length - 1], vs.h.time()); vs.xn = 0; }
        return vs.x0 + (vs.xn++) * (W.ms || 32) / 1000;
      };
      const D = DNA(), W = o.who || DN_COMM, talk = on => { if (D) D.talk(on, W.talker || 'c'); };
      if (VO && !o.keep) VO.stop(60);   // nobody talks over the next line
      const end = () => {
        DN.typing = null; DN.stopLine = null; talk(false);
        if (o.hold) { el.classList.add('wait'); res(); return; }
        if (nx) nx.classList.add('on');
        DN.res = () => { DN.res = null; if (nx) nx.classList.remove('on'); if (VO) VO.stop(80); Snd.play('tap'); res(); };
        if (o.auto) setTimeout(() => { if (DN.res) DN.res(); }, o.auto);
      };
      const step = () => {
        el.classList.remove('wait');
        while (i < ops.length) {
          const op = ops[i++];
          if (op.v) { vs = null; if (!fast && !DN.skip && !Snd.muted && VO && VO.has(op.v)) { vs = { id: op.v, lead: op.quiet ? 1e9 : op.lead, h: null, ms: op.ms, stop: op.stop }; if (op.now && !op.quiet) vStart(); } continue; }
          if (op.ve) {   // the stretch closes once its last recorded word has been said
            if (vs && vs.h && !fast && !DN.skip) { const T = vs.h.clip.t, left = T[T.length - 1] - vs.h.time(); if (left > 0.012 && !vs.h.done()) { i--; talk(true); t = setTimeout(step, Math.min(left * 1000, 250)); return; } }
            vs = null; talk(false); continue;
          }
          if (op.p) { if (fast || DN.skip || (vs && vs.h)) continue; talk(false); el.classList.add('wait'); t = setTimeout(step, op.p); return; }
          if (op.fx) { try { op.fx(); } catch (e) { console.warn(e); } continue; }
          if (op.show) { op.show.classList.add('in'); continue; }
          if (vs && (fast || DN.skip)) vs = null;
          if (vs && op.wd && op.wd.k >= vs.lead && (vs.h || vStart())) {
            if (op.due == null) op.due = vDue(op);
            const wait = op.due - vs.h.time();
            if (wait > 0.012) { i--; const gap = wait > 0.16; talk(!gap); if (wait > 0.3) el.classList.add('wait'); t = setTimeout(step, Math.min(wait * 1000, 250)); return; }
            op.c.classList.add('in'); talk(true); continue;
          }
          op.c.classList.add('in');
          if (vs && op.wd && !fast && !DN.skip) {   // the silent words before the recording comes in
            const stop = /[.,!?…—:;]/.test(op.c.textContent);
            talk(false); t = setTimeout(step, stop ? (vs.stop || W.stop || 190) : (vs.ms || W.ms || 32)); return;
          }
          if (!fast && !DN.skip) {
            const stop = /[.,!?…—:;]/.test(op.c.textContent);
            talk(!stop);
            if (!stop && (n++ & 1) === 0) Snd.voice(op.bold, W.pitch, W.jit);
            t = setTimeout(step, stop ? (W.stop || 190) : (W.ms || 32)); return;
          }
        }
        end();
      };
      DN.typing = () => { fast = true; clearTimeout(t); step(); };
      DN.stopLine = () => { DN.stopLine = null; clearTimeout(t); DN.typing = null; talk(false); if (VO) VO.stop(0); res(); };
      step();
    });
  }
  // who the lower third belongs to: name, a line under it, an accent colour, whose mouth moves, and how they sound
  const DN_COMM = { name: 'THE COMMISSIONER', sub: 'HARDWOOD LEAGUE', color: '', talker: 'c', pitch: 208 };
  function dnWho(w) {
    const box = $('#dn-say', ui), tab = $('.dn-who', ui); if (!box || !tab || DN.who === w) return;
    DN.who = w;
    tab.innerHTML = `<b>${esc(w.name)}</b><span>${esc(w.sub || '')}</span>`;
    box.style.setProperty('--spk', w.color || '#2f7bff'); box.classList.toggle('spk', !!w.color);
    retrigger(tab, 'swap');
  }
  function dnTap(e) {
    if (e.target.closest('.dn-panel') || e.target.closest('.dn-q') || e.target.closest('.dn-skip') || e.target.closest('.og')) return;
    if (DN.intro) { const D = DNA(); if (D) D.skipIntro(); return; }
    if (DN.locked) return;
    if (DN.typing) { DN.typing(); return; }
    if (DN.res) DN.res();
  }
  // a prompt panel under the stage: resolves when dnAct('go') accepts it. `float`: the stage stays full screen.
  function dnPanel(html, cls, float) {
    const pn = $('#dn-panel', ui), d = $('#dn', ui);
    pn.className = 'dn-panel on ' + (cls || '') + (float ? ' float' : ''); pn.innerHTML = html; pn.scrollTop = 0;
    d.classList.toggle('dn-open', !float); d.dataset.p = cls || '';
    return new Promise(res => { DN.done = v => { DN.done = null; res(v); }; });
  }
  function dnClose() { const pn = $('#dn-panel', ui); if (pn) { pn.className = 'dn-panel'; pn.innerHTML = ''; } const d = $('#dn', ui); if (d) { d.classList.remove('dn-open'); d.dataset.p = ''; } }
  const ft = i => `${Math.floor(i / 12)}'${i % 12}"`;
  // what the big screen says about the prospect right now
  function dnWall() {
    const d = draft.dn, L = draft.look;
    const o = { mode: 'prospect', sil: !d.reveal, tag: d.tag || 'THE PROSPECT', from: d.fromLab || '', arch: d.arch ? String(d.arch).toUpperCase() : '', kit: d.reveal && d.kit ? { primary: d.kit.primary, secondary: d.kit.secondary, number: draft.number } : null };
    if (d.stats) o.stats = { ht: ft(L.heightIn), wt: L.weightLb, ws: ft(wsOf(L)), pos: String(draft.position || '') };
    return o;
  }
  function dnStageLook() {
    const D = DNA(); if (!D || !draft || !draft.dn) return;
    D.setLook(Object.assign({}, draft.look));
    if (draft.dn.wall) D.screen(dnWall());
  }
  function dnNameChanged() { const b = $('#dn-go-b', ui); if (b && draft.dn && draft.dn.step === 'name') b.classList.toggle('off', !(draft.name || '').trim()); }

  // ---- the origin reveal: three trading cards, each with its own colour, entrance and living illustration
  const OGC = {
    normal: { a: '#ff3246', b: '#4d040f', ghost: 'COLLEGE' },
    c_liga: { a: '#2f7dff', b: '#04114a', ghost: 'EUROPA' },
    c_chosen: { a: '#1ee673', b: '#01180d', ghost: 'CHOSEN' }
  };
  // original characters in the game's own style: college greats, European greats, and one glowing silhouette
  const LEGENDS = {
    normal: [[{ heightIn: 80, weightLb: 225, skin: 4, hair: 'afro', hairColor: '#1a1a1a', headband: null, shoes: '#f4f1ff' }, { primary: '#f4f1ff', secondary: '#b3202a', number: 33 }, 'dunk', 2],
      [{ heightIn: 75, weightLb: 185, skin: 2, hair: 'flat', hairColor: '#3a2a1a', headband: '#f4f1ff', shoes: '#f4f1ff' }, { primary: '#1f3c88', secondary: '#ffd23f', number: 12 }, 'celebrate', 1],
      [{ heightIn: 85, weightLb: 255, skin: 5, hair: 'bald', hairColor: '#1a1a1a', headband: null, shoes: '#14122b' }, { primary: '#1f6b3a', secondary: '#f4f1ff', number: 50 }, 'idle', 0]],
    c_liga: [[{ heightIn: 82, weightLb: 230, skin: 0, hair: 'long', hairColor: '#c9a15a', headband: '#1d4fa8', shoes: '#f4f1ff' }, { primary: '#f4f1ff', secondary: '#1d4fa8', number: 7 }, 'shoot', 2],
      [{ heightIn: 76, weightLb: 190, skin: 1, hair: 'buzz', hairColor: '#2a1a10', headband: null, shoes: '#14122b' }, { primary: '#7a1f2b', secondary: '#ffd23f', number: 5 }, 'sizeup', 2],
      [{ heightIn: 84, weightLb: 245, skin: 2, hair: 'flat', hairColor: '#1a1a1a', headband: null, shoes: '#f4f1ff' }, { primary: '#ffd23f', secondary: '#1d4fa8', number: 13 }, 'idle', 0]],
    c_chosen: [[{ heightIn: 80, weightLb: 245, skin: 3, hair: 'buzz', hairColor: '#1a1a1a', headband: '#f4f1ff', shoes: '#f4f1ff' }, { primary: '#ffd23f', secondary: '#14122b', number: 1 }, 'celebrate', 1]]
  };
  const ogSil = new WeakMap();
  function silOf(cv, col) {
    let m = ogSil.get(cv); if (!m) ogSil.set(cv, m = {});
    if (m[col]) return m[col];
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const g = c.getContext('2d');
    g.drawImage(cv, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height);
    return (m[col] = c);
  }
  function ogFig(g, cv, cx, base, k, o) {
    o = o || {}; const w = cv.width * k, h = cv.height * k, x = -w / 2, y = -h;
    g.save(); g.translate(cx, base); if (o.rot) g.rotate(o.rot); g.globalAlpha = o.alpha == null ? 1 : o.alpha; g.imageSmoothingEnabled = false;
    if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = o.blur || 14; }
    if (o.outline) { const s = silOf(cv, o.outline), d = o.ow || 2; for (let a = 0; a < 8; a++) g.drawImage(s, x + Math.cos(a * Math.PI / 4) * d, y + Math.sin(a * Math.PI / 4) * d, w, h); }
    g.shadowBlur = 0;
    g.drawImage(o.sil ? silOf(cv, o.sil) : cv, x, y, w, h);
    g.restore();
  }
  const easeOut = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const easeBack = x => { x = clamp(x, 0, 1); const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  function ogType(g, s, x, y, px, fill, o) {
    o = o || {}; g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot);
    g.font = `italic 800 ${px}px "Barlow Condensed","Arial Narrow","Helvetica Neue",Arial,sans-serif`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
    if (o.stroke) { g.lineWidth = o.lw || 1; g.strokeStyle = o.stroke; g.strokeText(s, 0, 0); }
    if (fill) { g.fillStyle = fill; g.fillText(s, 0, 0); }
    g.restore();
  }
  // one frame of a card's illustration. W x H are CSS pixels; t = seconds since the card landed (below 0: not yet)
  function ogDraw(g, id, W, H, t, now) {
    const SP = window.HR && window.HR.Sprites, C = OGC[id], list = LEGENDS[id] || [];
    const P = i => { const d = list[i]; try { return SP && d ? SP.player(d[0], d[1], d[2], d[3]) : null; } catch (e) { return null; } };
    const base = H * 0.76, cx = W / 2, e = easeBack(t / 0.55), e2 = easeOut((t - 0.12) / 0.6);
    let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, C.a); gr.addColorStop(0.62, C.b); gr.addColorStop(1, '#02030a');
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    if (id === 'c_chosen') {
      // a dark emerald room, rays turning behind the figure, light rising off the floor
      const rg = g.createRadialGradient(cx, H * 0.46, 4, cx, H * 0.46, H * 0.62);
      rg.addColorStop(0, 'rgba(120,255,190,0.95)'); rg.addColorStop(0.28, 'rgba(30,230,115,0.5)'); rg.addColorStop(1, 'rgba(1,24,13,0)');
      g.fillStyle = '#010d07'; g.fillRect(0, 0, W, H); g.fillStyle = rg; g.fillRect(0, 0, W, H);
      g.save(); g.translate(cx, H * 0.46); g.rotate(now * 0.22); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) { g.rotate(Math.PI * 2 / 14); g.fillStyle = `rgba(90,255,170,${i % 2 ? 0.1 : 0.2})`; g.beginPath(); g.moveTo(0, 0); g.lineTo(-H * 0.06, -H); g.lineTo(H * 0.06, -H); g.closePath(); g.fill(); }
      g.restore();
      ogType(g, C.ghost, W * 0.5, H * 0.16, W * 0.34, null, { stroke: 'rgba(160,255,205,0.22)', lw: 1 });
    } else {
      // speed lines sliding across, a giant outline word running up the side, a halftone floor
      g.save(); g.globalCompositeOperation = 'lighter';
      const dir = id === 'normal' ? 1 : -1;
      for (let i = 0; i < 7; i++) {
        const w = 8 + (i * 13) % 22, x = ((now * (22 + i * 9) + i * 61) % (W + 160)) - 80, xx = dir > 0 ? x : W - x;
        g.fillStyle = `rgba(255,255,255,${0.05 + 0.035 * (i % 3)})`;
        g.beginPath(); g.moveTo(xx, H); g.lineTo(xx + w, H); g.lineTo(xx + w + dir * 70, 0); g.lineTo(xx + dir * 70, 0); g.closePath(); g.fill();
      }
      g.restore();
      const gy = ((now * 16) % (H * 1.1));
      [0, 1].forEach(k => ogType(g, C.ghost, W * (id === 'normal' ? 0.84 : 0.16), H * 0.55 - gy + k * H * 1.1, W * 0.36, null, { stroke: 'rgba(255,255,255,0.26)', lw: 1, rot: -Math.PI / 2 }));
      if (id === 'c_liga') {   // a slow ring of stars
        g.save(); g.translate(cx, H * 0.4); g.rotate(now * 0.25); g.fillStyle = 'rgba(255,255,255,0.85)';
        for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.save(); g.translate(0, -W * 0.36 * e2); g.rotate(-now * 0.25 - i * Math.PI / 6);
          g.beginPath(); for (let s = 0; s < 10; s++) { const r = s % 2 ? 1.3 : 3.2, a = s * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.restore(); }
        g.restore();
      } else {   // a sunburst behind the dunk
        g.save(); g.translate(cx, H * 0.42); g.rotate(-now * 0.15); g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 10; i++) { g.rotate(Math.PI / 5); g.fillStyle = 'rgba(255,190,190,0.13)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-9, -H * 0.5 * e2); g.lineTo(9, -H * 0.5 * e2); g.closePath(); g.fill(); }
        g.restore();
      }
      for (let y = 0; y < 9; y++) for (let x = 0; x < 16; x++) { const r = (y / 9) * 1.5; g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(x * (W / 15) + (y % 2) * 4, H * 0.66 + y * 6, r, 0, Math.PI * 2); g.fill(); }
    }
    // the floor glow
    const fg = g.createRadialGradient(cx, base, 2, cx, base, W * 0.5); fg.addColorStop(0, 'rgba(255,255,255,0.5)'); fg.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.translate(0, base * 0.72); g.scale(1, 0.28); g.fillStyle = fg; g.fillRect(0, 0, W, H * 2); g.restore();
    if (t >= 0) {
      const K = W / 122;
      if (id === 'c_chosen') {
        const c = P(0); if (c) {
          const pulse = 0.5 + 0.5 * Math.sin(now * 2.6), y = base + (1 - e) * 60;
          ogFig(g, c, cx, y, 2.05 * K, { sil: '#00140a', outline: '#c9ffe0', ow: 2.2, glow: `rgba(60,255,150,${0.7 + 0.3 * pulse})`, blur: 14 + 10 * pulse, alpha: clamp(t / 0.3, 0, 1) });
          // the glimmer that runs across him
          g.save(); g.globalCompositeOperation = 'lighter'; const sx = ((now * 0.42) % 1.6 - 0.3) * W * 1.4;
          const sg = g.createLinearGradient(sx - 26, 0, sx + 26, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(210,255,230,0.42)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
          g.transform(1, 0, -0.35, 1, 0, 0); g.fillStyle = sg; g.fillRect(sx - 26 + H * 0.2, 0, 52, H); g.restore();
          // a crown over his head
          const cy = y - c.height * 2.05 * K - 4 + Math.sin(now * 2) * 2, cw = 13 * K;
          g.save(); g.translate(cx, cy); g.shadowColor = 'rgba(120,255,180,1)'; g.shadowBlur = 12; g.fillStyle = '#eafff2'; g.globalAlpha = e2;
          g.beginPath(); g.moveTo(-cw, 6); g.lineTo(-cw, -5); g.lineTo(-cw / 2, 1); g.lineTo(0, -9); g.lineTo(cw / 2, 1); g.lineTo(cw, -5); g.lineTo(cw, 6); g.closePath(); g.fill(); g.restore();
        }
        // sparks drifting up
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 22; i++) {
          const sp = 0.07 + (i * 37 % 10) / 90, ph = (i * 0.618) % 1, yy = H - ((now * sp + ph) % 1) * H * 1.05, xx = ((i * 73) % 100) / 100 * W + Math.sin(now * 1.3 + i) * 5;
          const tw = 0.4 + 0.6 * Math.abs(Math.sin(now * 3.1 + i * 1.7)), r = (1 + (i % 3)) * tw;
          g.fillStyle = `rgba(200,255,225,${0.85 * tw})`; g.beginPath(); g.moveTo(xx, yy - r * 2.2); g.lineTo(xx + r * 0.6, yy); g.lineTo(xx, yy + r * 2.2); g.lineTo(xx - r * 0.6, yy); g.closePath(); g.fill();
          g.beginPath(); g.moveTo(xx - r * 2.2, yy); g.lineTo(xx, yy + r * 0.6); g.lineTo(xx + r * 2.2, yy); g.lineTo(xx, yy - r * 0.6); g.closePath(); g.fill();
        }
        g.restore();
      } else {
        const back = id === 'normal' ? '#8f0c1d' : '#103aa8', tint = id === 'normal' ? 'rgba(255,170,178,0.95)' : 'rgba(170,205,255,0.95)';
        const l = P(1), r = P(2), m = P(0), eb = easeOut((t - 0.18) / 0.5);
        if (r) ogFig(g, r, cx + W * 0.27 + (1 - eb) * 50, base - 6, 1.5 * K, { sil: back, outline: tint, ow: 1, alpha: eb });
        if (l) ogFig(g, l, cx - W * 0.27 - (1 - eb) * 50, base - 4, 1.5 * K, { sil: back, outline: tint, ow: 1, alpha: eb });
        if (m) {
          const fl = Math.sin(now * 1.7) * 2, up = id === 'normal' ? 9 : 5;
          g.save(); g.globalAlpha = 0.35 * e2; g.fillStyle = '#000'; g.beginPath(); g.ellipse(cx, base + 2, 26 * K, 5, 0, 0, Math.PI * 2); g.fill(); g.restore();
          ogFig(g, m, cx + (id === 'normal' ? -1 : 1) * (1 - e) * 70, base - up * e2 + fl + (1 - e) * 30, 1.85 * K, { outline: '#ffffff', ow: 2, rot: (id === 'normal' ? -0.09 : 0.07) * e, glow: 'rgba(0,0,0,0.55)', blur: 10, alpha: clamp(t / 0.2, 0, 1) });
        }
      }
    }
    // the fade the name sits on, and a flash as the card lands
    gr = g.createLinearGradient(0, H * 0.6, 0, H); gr.addColorStop(0, 'rgba(2,4,12,0)'); gr.addColorStop(0.55, 'rgba(2,4,12,0.86)'); gr.addColorStop(1, 'rgba(2,4,12,0.98)');
    g.fillStyle = gr; g.fillRect(0, H * 0.6, W, H * 0.4);
    if (t >= 0 && t < 0.4) { g.fillStyle = `rgba(255,255,255,${0.75 * (1 - t / 0.4)})`; g.fillRect(0, 0, W, H); }
    g.restore();
  }
  const OG_AT = { normal: 0.45, c_liga: 1.0, c_chosen: 1.85 };   // when each card arrives, in seconds
  function ogOpen(year) {
    const host = $('#dn', ui); if (!host) return Promise.resolve('normal');
    const og = document.createElement('div'); og.className = 'og'; og.id = 'og';
    og.innerHTML = `<div class="og-bg"><i></i><i></i><i></i></div>
      <div class="og-head"><small>HARDWOOD DRAFT ${year} <em>ROUND ONE</em></small><b>PICK YOUR ORIGIN</b><span>Every legend starts somewhere. Where did yours?</span>
        <button class="dn-q" data-act="dnInfo" aria-label="Origin details">?</button></div>
      <div class="og-cards">${['normal', 'c_liga', 'c_chosen'].map(id => { const o = DN_ORG[id]; return `<button class="og-card dn-org o-${id}" data-act="dnOrigin" data-arg="${id}" style="--c:${OGC[id].a};--c2:${OGC[id].b}">
        <canvas class="og-art" data-art="${id}"></canvas><span class="og-glint"></span>${o.rare ? `<span class="og-rare">${o.rare}</span>` : ''}
        <span class="og-txt"><i>${o.pre}</i><b>${o.name}</b><small>${esc(o.sub)}</small></span></button>`; }).join('')}</div>
      <div class="og-detail" id="og-detail"><p class="og-hint">Tap a card to read its story</p></div>
      <div class="dn-go og-gow"><button class="og-go off" id="dn-go-b" data-act="dnGo">PICK ONE</button></div>`;
    host.appendChild(og);
    const t0 = performance.now(), dpr = Math.min(window.devicePixelRatio || 1, 2), cvs = $$('.og-art', og);
    const loop = now => {
      if (!og.isConnected) return;
      requestAnimationFrame(loop);
      const sec = (now - t0) / 1000;
      cvs.forEach(cv => {
        const w = cv.clientWidth, h = cv.clientHeight; if (w < 4 || h < 4) return;
        if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
        const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
        try { ogDraw(g, cv.dataset.art, w, h, DN.skip ? Math.max(1, sec) : sec - OG_AT[cv.dataset.art] - 0.25, sec); } catch (e) { /* art is optional */ }
      });
    };
    requestAnimationFrame(loop);
    requestAnimationFrame(() => og.classList.add('on'));
    const later = (ms, fn) => setTimeout(() => { if (og.isConnected && !DN.skip) fn(); }, ms);
    later(OG_AT.normal * 1000, () => Snd.play('whoosh')); later(OG_AT.normal * 1000 + 330, () => Snd.play('thud'));
    later(OG_AT.c_liga * 1000, () => Snd.play('whoosh')); later(OG_AT.c_liga * 1000 + 360, () => Snd.play('coin'));
    later(OG_AT.c_chosen * 1000 + 150, () => Snd.play('shimmer'));
    DN.pick = null;
    return new Promise(res => { DN.done = v => {
      DN.done = null; og.classList.add('out'); Snd.play('perfect');
      setTimeout(() => { og.remove(); res(v); }, DN.skip ? 80 : 820);
    }; });
  }
  function dnInfo() {
    const row = id => { const o = DN_ORG[id]; return `<div class="dn-inf o-${id}"><b>${ORG_FULL[id]}</b><small>${esc(o.sub)}</small><ul>${o.fx.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>`; };
    modal({ title: 'CAREER ORIGINS', cls: 'dn-infm', buttons: [{ label: 'GOT IT', value: true }],
      html: `${row('normal')}${row('c_liga')}${row('c_chosen')}
        <div class="dn-inf spot"><b>THE SPOTLIGHT (CHOSEN ONE)</b><p>Everyone loses some Composure for a bad first game, missing a game-winner, missing easy shots (layups, dunks, free throws) in clutch time, or playing badly in big games and the playoffs. Under the spotlight every one of those costs <b>3 times</b> as much. Get your Composure to an <b>A</b> (77) and the spotlight is yours for good: the extra penalty is gone forever. Be the Chosen One, or fall under the lights.</p></div>
        <p class="dim sm">Fame changes how defences treat you and what contracts you get. Fans bring in merch money after every game and grow when you play well. These origins are only for your player; the league's players have their own.</p>` });
  }
  async function openDraft() {
    G = null; setMode('title');
    draft = newDraft(); draft.name = ''; draft.want = {}; draft.step = 'look';
    draft.od = { origin: 'normal', rolls: 0, rolled: true }; draft.dn = { step: 'intro', wall: false };
    const D = DNA();
    let year = 2027; try { const pre = simQ('draftNight', { position: draft.position }); if (pre && pre.year) year = pre.year; } catch (e) {}
    draft.dn.year = year;
    document.body.classList.add('draftnight');
    music('draft');
    scene('setScene', 'title', { look: draft.look, kit: draftKit() });
    scene('sleep', true);
    const root = show(`<div class="dn" id="dn">
        <div class="dn-stage" id="dn-stage"><div class="dn-vig"></div>
          <div class="dn-bug"><em>LIVE</em><b>HARDWOOD DRAFT</b><span>${year}</span></div>
          <button class="dn-skip" data-act="dnSkip">FAST <i>»</i></button></div>
        <div class="dn-title" id="dn-title"><div class="dt-mark">${SHIELD}</div><small>THE HARDWOOD LEAGUE PRESENTS</small><b>DRAFT <span>${year}</span></b><i>LIVE · ROUND ONE</i></div>
        <div class="dn-say" id="dn-say"><div class="dn-who"><b>THE COMMISSIONER</b><span>HARDWOOD LEAGUE</span></div><p id="dn-txt"></p><i id="dn-next"></i></div>
        <div class="dn-panel" id="dn-panel"></div>
        <div class="dn-black"></div></div>`, 'title dnight');
    root.addEventListener('click', dnTap);
    if (D) D.mount($('#dn-stage', ui), { year });
    const live = !!(D && D.mounted());
    if (live) D.screen({ mode: 'open' });
    if (!live) $('#dn', ui).classList.add('flat');
    DN.skip = false; DN.who = null; DN.locked = false; DN.intro = false; Snd.vk = 1;
    // recorded voices (v17): the commissioner's set lines and your interview answer. vo(id) is the segment that
    // starts a recording; the lines that hold the year are only recorded for 2027 (every draft night so far).
    const VO = (window.HR && window.HR.Voice) || null, vo = (id, x) => Object.assign({ v: id }, x || {}), y27 = year === 2027;
    if (VO) { Snd.init(); VO.level(1); VO.load(Snd.ctx); }
    const say = (segs, o) => dnLine(segs, o);
    const flashes = r => D && D.flashes(r);
    const shot = (n, r) => D && D.shot(n, r);
    // ---- the open: the camera drops in from high on the left and settles on the podium. The commissioner does not
    // wait for it: he starts speaking half a second in, over the move (Shine, v12.4).
    if (live) {
      const tt = $('#dn-title', ui), early = () => draft && draft.dn && draft.dn.step === 'intro' && D.mounted();
      Snd.play('sting'); flashes(0.9);
      setTimeout(() => tt && tt.classList.add('on'), 500);
      setTimeout(() => { if (tt) tt.classList.add('out'); if (early()) D.screen({ mode: 'title' }); }, 6200);
      D.intro(11.5).then(() => { if (tt) tt.classList.add('out'); if (early()) D.screen({ mode: 'title' }); });
    }
    if (!draft || !draft.dn || !$('#dn', ui)) return;
    // count the half second from the first picture, not from the tap (the stage takes a moment to build)
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    await Promise.all([new Promise(r => setTimeout(r, 500)), VO && !Snd.muted ? VO.wait('c_open', 1600) : null]);
    if (!draft || !draft.dn || !$('#dn', ui)) return;
    await say([y27 ? vo('c_open') : '', 'Good evening,', { p: 260 }, ' and welcome to the ', { b: `${year} Hardwood Draft!` }, { fx: () => { flashes(2.5); D && D.burst(10); Snd.play('cheer'); } }]);
    flashes(0.8); shot('push', 1.1);
    await say([y27 ? vo('c_next') : '', 'With the ', { b: 'next pick' }, ' in the ', String(year), ' draft…', { p: 650 }, ' from—'], { hold: true });
    // ---- 1. origin
    draft.dn.step = 'origin';
    if (D) D.screen({ mode: 'origin' });
    await dsleep(450);
    const origin = await ogOpen(year);
    draft.od.origin = origin; draft.dn.origin = origin;
    if (origin === 'normal') draft.dn.school = pick(COLLEGES);
    if (VO) VO.load(null, dnRepIds(origin, draft.dn.school));   // v30: the sideline reporter's questions for this origin
    draft.dn.fromLab = origin === 'normal' ? draft.dn.school : origin === 'c_liga' ? 'La Liga' : 'Straight from high school';
    draft.dn.wall = true; draft.dn.tag = 'THE PROSPECT';
    dnStageLook();
    if (origin === 'normal') await say(['…from— ', { p: 350 }, { b: draft.dn.school + '.' }]);
    else if (origin === 'c_liga') await say([vo('c_liga', { lead: 1 }), '…from— ', { p: 400 }, { b: 'La Liga.' }, { fx: () => D && D.burst(4) }]);
    else await say([vo('c_hs', { lead: 1 }), '…from— ', { p: 500 }, { a: 'he looks up from the card' }, { p: 700 }, { b: 'straight from high school!' }, { fx: () => { flashes(4); D && D.burst(16); shake(false); Snd.play('cheer'); } }]);
    flashes(0.8);
    // ---- 2. measurements
    draft.dn.step = 'body';
    await say([vo('n6'), "6'—"], { hold: true });
    draft.dn.stats = true; shot('podium', 2.4);
    const bodyP = dnPanel(`<div class="dn-ph"><b>YOUR MEASUREMENTS</b><small>Position, height, weight and wingspan</small></div>${createMarkup()}
      <div class="dn-go"><button class="btn big gold" id="dn-go-b" data-act="dnGo">THAT'S ME</button></div>`, 'p-body');
    bindCreate($('#dn-panel', ui)); refreshCreate();
    await bodyP;
    dnClose(); shot('push', 1.6);
    const L = draft.look, h = L.heightIn, w = L.weightLb, wsT = ft(wsOf(L));
    // the height is read out from recorded numbers (v17.3): "six", then the inches; nothing is said for 0 inches
    const inch = h % 12, vin = inch ? vo('n' + inch) : vo('n6', { quiet: 1 }), ve = { ve: 1 };
    if (h >= 84) {
      await say([vo('n6'), "6'— ", ve, { fx: () => { D && D.pose('c', 'cough'); shake(true); Snd.play('thud'); } }, vo('c_sorry', { now: 1 }), { a: 'coughs' }, { p: 900 }, ' Sorry.', { p: 450 }, ' Wow.', { ve: 1 }, { p: 600 },
        { fx: () => D && D.pose('c', 'read') }, ' ', vo('n7'), { b: "7'" }, ve, vin, { b: `${inch}",` }, ve, ` ${w}, `, { b: `${wsT} wingspan.` }, { fx: () => { flashes(3); D && D.burst(10); } }]);
    } else if (h < 72) {
      await say([vo('n6'), "6'…", ve, { p: 800 }, { a: 'a long pause as he reads the card again' }, { p: 1000 }, { fx: () => D && D.pose('c', 'laugh') }, vo('c_pfft'), 'pffft', { p: 500 }, { a: 'holding in a laugh' },
        { p: 700 }, ' Sorry. ', ve, { fx: () => D && D.pose('c', 'read') }, { p: 350 }, vo('n5'), { b: '5 feet…' }, ve, { p: 1200 }, ' ', vin, { b: `${inch} inches.` }, ve, ` ${w}, ${wsT} wingspan.`]);
    } else {
      await say([vo('n6'), "6'—", ve, { p: 350 }, '…', { p: 300 }, vin, { b: `${inch}".` }, ve, ` ${w}, ${wsT} wingspan.`]);
    }
    flashes(0.8);
    // ---- 3. archetype
    draft.dn.step = 'build';
    await say([vo('c_known'), '…known as a…'], { hold: true });
    shot('podium', 2.4);
    const rules = simQ('createRules', origin) || { ovrCap: 60 };
    const buildP = dnPanel(`<div class="dn-ph"><b>BUILD YOUR PLAYER</b><small>Who you are at 99 OVR · drafted at <b class="gold">${rules.startOvr || rules.ovrCap} OVR</b></small></div>${createMarkup()}
      <div class="dn-go"><button class="btn big gold" id="dn-go-b" data-act="dnGo">LOCK IT IN</button></div>`, 'p-build');
    bindCreate($('#dn-panel', ui)); setStep('build', true);
    if (!Object.keys(draft.want || {}).length) buildAct('auto');
    await buildP;
    const bi = buildInfo(), arch = archOf(buildFake(bi));
    dnClose(); shot('push', 1.6);
    draft.dn.arch = arch.name; dnStageLook();
    await say(['…', { g: String(arch.name).toUpperCase() }, '!', { fx: () => { flashes(3.5); D && D.burst(14); if (D) D.white(0.5); Snd.play('perfect'); } }]);
    flashes(0.8);
    // ---- 4. the draft order
    draft.dn.step = 'board'; draft.dn.wall = false;
    let dn = null; try { dn = sim('draftNight', { origin, position: draft.position, attrs: bi.attrs }); } catch (e) { console.error(e); }
    if (!dn) dn = { year, before: [], pick: 1, team: myTeamFallback(), why: '' };
    draft.dn.result = dn;
    shot('podium', 2.4);
    const boardP = dnPanel(`<div class="dn-ph"><b>THE DRAFT BOARD</b><small>Worst team picks first. Will they take you?</small></div>
      <div class="dn-board" id="dn-board"></div><div class="dn-go"><button class="btn big gold off" id="dn-go-b" data-act="dnGo">…</button></div>`, 'p-board');
    const brd = $('#dn-board', ui);
    const teamRow = (r, mine) => `<div class="dn-pk ${mine ? 'me' : ''}" style="--tc:${r.team.primary || '#2f7bff'}"><b class="dn-n">${r.pick}</b><img class="logo xs" src="${logoURL(r.team)}" alt=""><span class="dn-t"><b>${esc(r.team.city)} ${esc(r.team.name)}</b><small>${mine ? esc(dn.why || '') : 'Takes a ' + esc(r.took) + ' · ' + esc(r.why)}</small></span>${mine ? `<i class="dn-otc">ON THE CLOCK</i>` : ''}</div>`;
    for (const r of dn.before) {
      if (D) D.screen({ mode: 'clock', team: r.team, pick: r.pick });
      brd.insertAdjacentHTML('beforeend', teamRow(r, false)); brd.scrollTop = brd.scrollHeight; Snd.play('tick');
      await dsleep(dn.before.length > 12 ? 260 : 460);
    }
    if (D) { D.screen({ mode: 'clock', team: dn.team, pick: dn.pick }); D.tint(dn.team.primary, dn.team.secondary); D.white(0.6); }
    brd.insertAdjacentHTML('beforeend', teamRow({ pick: dn.pick, team: dn.team }, true)); brd.scrollTop = brd.scrollHeight;
    Snd.play('coin'); flashes(2);
    const gb = $('#dn-go-b', ui); if (gb) { gb.classList.remove('off'); gb.textContent = 'CONTINUE'; }
    await boardP;
    dnClose(); shot('push', 1.6);
    if (D) D.screen({ mode: 'pick', team: dn.team, pick: dn.pick });
    await say(['With the ', { b: (simQ('ordinal', dn.pick) || String(dn.pick)) + ' pick' }, ' in the ', String(year), ' Hardwood Draft,', { p: 450 }, ' the ', { b: `${dn.team.city} ${dn.team.name}` }, ' select…'], { hold: true });
    // ---- 5. name + look (the screen shows you in your new team's colours while you choose)
    draft.dn.step = 'name'; draft.dn.kit = { primary: dn.team.primary, secondary: dn.team.secondary };
    draft.dn.wall = true; draft.dn.reveal = true; draft.dn.tag = `PICK ${dn.pick} · ${dn.team.abbr || ''}`; draft.dn.fromLab = `${dn.team.city} ${dn.team.name}`;
    shot('podium', 2.4); dnStageLook();
    const nameP = dnPanel(`<div class="dn-ph"><b>NAME YOUR LEGEND</b><small>Name, number and look</small></div>${createMarkup()}
      <div class="dn-go"><button class="btn big gold off" id="dn-go-b" data-act="dnGo">THAT'S MY NAME</button></div>`, 'p-name');
    bindCreate($('#dn-panel', ui)); refreshCreate(); dnNameChanged();
    await nameP;
    dnClose();
    draft.dn.wall = false;
    const nm = (draft.name || '').trim() || 'Rookie';
    // ---- 6. the walk-out: he steps round the podium, you come in from the open side of the stage
    shot('push', 1.6);
    if (D) D.screen({ mode: 'name', team: dn.team, pick: dn.pick, name: nm, arch: String(draft.dn.arch || '').toUpperCase() });
    await say([{ g: nm.toUpperCase() }, '!', { fx: () => { flashes(6); D && D.burst(24); if (D) D.white(0.9); Snd.play('perfect'); Snd.play('cheer'); } }], { hold: true });
    if (live) {
      D.setLook(Object.assign({}, draft.look)); D.setKit({ primary: dn.team.primary, secondary: dn.team.secondary, cap: 1 });
      D.place('y', 5.6, 0.95); D.show('y', true); D.pose('c', 'idle');
      await dsleep(600);
      const box = $('#dn-say', ui); if (box) box.classList.remove('on');
      shot('walk', 1.3);
      await dsleep(500);
      await Promise.all([D.walk('y', 0.52, DN.skip ? 9 : 1.7, 'idle'), dsleep(900).then(() => D.walk('c', -0.42, DN.skip ? 9 : 0.9, 'idle', 0.95))]);
      shot('shake', 1.8);
      D.pose('y', 'shake', 'l'); D.pose('c', 'shake', 'r'); flashes(8); D.burst(22); Snd.play('coin'); Snd.play('cheer');
      D.confetti([dn.team.primary, dn.team.secondary, '#ffffff', '#bfe0ff']);
      await dsleep(2200);
      D.pose('y', 'wave', 'r'); D.pose('c', 'idle'); shot('hero', 1.2);
      await dsleep(700);
    }
    flashes(1.5);
    await say(['Welcome to the ', { b: `${dn.team.city} ${dn.team.name}` }, ', ', { p: 250 }, { b: nm + '.' }]);
    // ---- 7. down the steps to the media, the interview, and the white-out it ends on
    const white = await dnInterview({ D, live, nm, dn, origin, year });
    // ---- 8. TUTORIAL INTEGRATION POINT -------------------------------------------------------------------------
    // The interview always ends right here, mid-sentence, with the whole screen white (the #dn-white overlay is up
    // and fully opaque, the draft stage is still mounted underneath). Nothing else has happened yet: the career has
    // not been created. To connect the tutorial later, define
    //     window.HR.Tutorial = { start(ctx) { ...; return aPromise; } }
    // and it will be awaited here before the career begins. ctx = { origin, name, pick, team, position, look, year,
    // white } where `white` is the overlay element (fade it yourself, or leave it and it is faded for you after).
    // Until a tutorial exists the game goes straight on into the new career.
    const TUT = window.HR && window.HR.Tutorial;
    // v20: a flashback may leave something behind in tctx.result ({ flash: { traits, origin2, ending } }): what you did in
    // the memory goes into the career that is about to be created (the Chosen One's two free throws).
    const tctx = { origin, name: nm, pick: dn.pick, team: dn.team, position: draft.position, look: Object.assign({}, draft.look), year, white, school: draft.dn.school || '', number: draft.number, fast: !!DN.skip, result: null };
    music(ORIGIN_SONG[origin] || 'menu');   // v23: each flashback plays its origin's theme
    if (TUT && typeof TUT.start === 'function') {
      try { await TUT.start(tctx); } catch (e) { console.warn('HR.Tutorial.start', e); }
    }
    // -------------------------------------------------------------------------------------------------------------
    // ---- 9. v28 THE ROOKIE CONTRACT (signing.js): the white lifts onto black, the deal is slid across the table (the
    // real rookie scale for this pick), you sign the X line with your finger, the club stamps it and the white comes
    // back, so dnFinish lifts it off the career exactly as before.
    // v80 (Shine: no loading screen after the contract). The team has been known since the pick, so its city is built
    // now, off screen and a step at a time, while the white lifts onto the contract. The welcome then opens on it.
    arrivalWarm(dn.team);
    const SIGN = window.HR && window.HR.Signing;
    if (SIGN && typeof SIGN.run === 'function' && white && white.isConnected) {
      music(null);
      try { await SIGN.run({ white, app, Snd, team: dn.team, name: nm, pick: dn.pick, year, number: draft.number, position: draft.position, origin, fast: !!DN.skip, logo: logoURL(dn.team) }); } catch (e) { console.warn('HR.Signing', e); }
    }
    dnFinish(white, tctx.result);
  }
  // ---- the post-draft interview (v12.3). One script per origin; each has its own voice, pace and body language.
  // q: what the reporter asks, one box per entry. a: your answer. He never gets to the end of it: from `cut` on, the
  // picture fades to white while he is still telling the story (the words past `cut` are only there to be faded out).
  const IV_REP = { name: 'SIDELINE REPORTER', sub: 'HARDWOOD TV', color: '', talker: 'r', pitch: 330, jit: 0.08, ms: 30 };
  // v30: the reporter's questions are recorded (voice.js r_*). Your typed name cannot be: the recording stops before it,
  // the name types in silence ({ v, quiet }) and the rest of the line comes in after it. The school line has one take per
  // college (r_n2_0 … r_n2_9, in COLLEGES order); a school that is not in the list keeps the blips.
  const REP_IDS = { c_liga: ['r_l1a', 'r_l1b', 'r_l2', 'r_l3'], c_chosen: ['r_c1a', 'r_c1b', 'r_c2', 'r_c3'], normal: ['r_n1a', 'r_n1b', 'r_n3', 'r_n4'] };
  function dnRepIds(origin, school) {
    const ids = (REP_IDS[origin] || REP_IDS.normal).slice(), ci = COLLEGES.indexOf(school);
    if ((origin || 'normal') === 'normal' && ci >= 0) ids.push('r_n2_' + ci);
    return ids;
  }
  function dnScript(origin, nm, school) {
    const rv = (id, x) => Object.assign({ v: id }, x || {}), ci = COLLEGES.indexOf(school);
    // a recorded line that stops for your name: [before] + name in silence + [after]
    const named = (a, pre, b, name, post) => [rv(a), pre, { ve: 1 }, rv(b, { quiet: 1, ms: 18, stop: 110 }), { b: name }, { ve: 1 }, rv(b, { now: 1 }), post];
    if (origin === 'c_liga') return { color: '#2f7dff', listen: 'cool', talk: 'talk_cool', pitch: 150, jit: 0.03, ms: 58, stop: 300,
      q: [named('r_l1a', 'Hey, ', 'r_l1b', nm + ',', ' congratulations on getting drafted!'),
        [rv('r_l2'), 'You played basketball overseas in a league many people argue is ', { b: 'even tougher' }, ' than this one.'],
        [rv('r_l3'), 'How do you think that experience ', { b: 'prepared you' }, ' for this moment?']],
      a: [{ v: 'o_liga' }, 'Oh, yeah, uh…', { p: 700 }, " it's cool.", { p: 800 }, { a: 'shrugs' }, { p: 400 }, " Sorry if my English isn't that good, but ", { b: 'La Liga' }, ' was the best thing for me.', { p: 450 },
        ' Over there nobody cares how old you are.', { cut: 1 }, { p: 350 }, ' First practice, a guy twice my age puts an elbow in my ribs and says welcome. Second practice I gave it back. After that they passed me the ball, and by the end of the season the whole…'] };
    if (origin === 'c_chosen') return { color: '#1ee673', listen: 'proud', talk: 'talk_proud', pitch: 176, jit: 0.04, ms: 34, stop: 240,
      q: [named('r_c1a', "We're here with ", 'r_c1b', nm + ',', ' the').concat([' ', { b: 'number one overall pick' }, " in this year's draft, also known as ", { b: 'The Chosen One.' }]),
        [rv('r_c2'), "You've been in the spotlight since you were ", { b: '15,' }, " and now you've been drafted ", { b: 'straight out of high school.' }],
        [rv('r_c3'), 'Does all that ', { b: 'pressure' }, ' ever get to you?']],
      a: [{ v: 'o_chosen' }, { b: 'Not at all.' }, { p: 550 }, ' I was ', { b: 'made' }, ' for this.', { p: 600 }, ' In high school, the only thing that ever got to me was the bus ride home after a loss.', { cut: 1 }, { p: 300 },
        ' Cameras, crowds, magazine covers, all of that is just noise. Since I was fifteen I have known exactly where I was going, and every single night I stepped on that floor I made sure everybody in the building knew it too, because…'] };
    return { color: '#ff3246', listen: 'emo', talk: 'talk_emo', pitch: 196, jit: 0.3, ms: 50, stop: 330,
      q: [named('r_n1a', 'Hello, ', 'r_n1b', nm + '.', ' Congratulations on getting drafted!'),
        [ci >= 0 ? rv('r_n2_' + ci) : '', 'You were a standout player at ', { b: school + ',' }, " proving that you're ready for the professional league."],
        [rv('r_n3'), 'People are saying your ', { b: 'defining moment' }, ' came in the ', { b: 'final three minutes' }, ' of the championship game.'],
        [rv('r_n4'), 'Take us through that experience.']],
      a: [{ pose: 'sniff' }, { a: 'sniffle' }, { p: 900 }, { pose: 'emo' }, { v: 'o_normal' }, ' Yeah, man…', { p: 800 }, ' that was an ', { b: 'incredible' }, ' experience.', { p: 700 }, ' I remember it like it was yesterday.', { cut: 1 }, { p: 400 },
        ' We were down six with three minutes left and my legs were gone. The whole building was shaking. Coach grabbed my jersey, looked me dead in the eye and said, this is the moment you…'] };
  }
  // the fade that ends it: light blooms out of the picture and slowly takes the whole screen to white while he is
  // still talking; his voice thins out with it
  const WHITE_MS = 5000, VOX = () => (window.HR && window.HR.Voice) || null;
  function dnWhite() {
    const el = document.createElement('div'); el.className = 'dn-white'; el.id = 'dn-white'; el.innerHTML = '<i></i><b></b>';
    app.appendChild(el);
    let done; const p = new Promise(r => { done = r; });
    return { el, done: p, go() {
      if (el.classList.contains('go')) return;
      const ms = DN.skip ? 900 : WHITE_MS, t0 = performance.now();
      el.style.setProperty('--wd', ms + 'ms'); el.classList.add('go'); Snd.play('whiteout');
      const cv = $('.dn-cv', ui); if (cv) { cv.style.setProperty('--wd', ms + 'ms'); cv.classList.add('bloom'); }
      const D = DNA(); if (D) { D.flashes(14); D.burst(12); }
      const fade = () => { const k = (performance.now() - t0) / ms; Snd.vk = Math.max(0, 1 - k * 1.05); if (VOX()) VOX().level(Snd.vk); if (k < 1 && el.isConnected) requestAnimationFrame(fade); };
      fade();
      setTimeout(() => { el.classList.add('full'); Snd.vk = 1; if (VOX()) { VOX().stop(0); VOX().level(1); } done(el); }, ms);
    } };
  }
  async function dnInterview(c) {
    const { D, live, nm, dn, origin } = c, S = dnScript(origin, nm, draft.dn.school || 'college'), box = $('#dn-say', ui);
    const me = { name: nm.toUpperCase(), sub: `PICK ${dn.pick} · ${String(dn.team.city + ' ' + dn.team.name).toUpperCase()}`, color: S.color, talker: 'y', pitch: S.pitch, jit: S.jit, ms: S.ms, stop: S.stop };
    const say = (segs, o) => dnLine(segs, o), fast = () => DN.skip;
    if (live) {
      const sp = D.spot();
      if (box) box.classList.remove('on');
      D.flashes(1.2); D.pose('c', 'wave', 'l');
      // he turns from the handshake and heads for the steps, the camera travelling with him
      D.follow({ who: 'y', off: [1.4, 1.5, 7.6], toff: [0.7, 1.2, 0], w: 5.6 }, 1.3);
      await D.path('y', [[sp.stepX, 1.9], [sp.stepX, sp.stepZ - 0.15]], fast() ? 9 : 1.55, 'walk');
      D.pose('c', 'idle');
      // down the steps: the camera backs away in front of him and sinks as he comes down
      D.follow({ who: 'y', off: [0.8, 1.3, 4.4], toff: [0, 1.15, 0], w: 3.6 }, 1.5);
      await D.path('y', [[sp.stepX, sp.stepEnd + 0.25]], fast() ? 9 : 0.95, 'walk');
      // the reporter and crew are waiting by the tables
      D.shot('media', 1.25); D.pose('r', 'hold', 'r', 'ask');
      await D.path('y', [[sp.x, sp.z]], fast() ? 9 : 1.2, S.listen);
      D.pose('y', S.listen, 'r', S.talk);
      await dsleep(500);
    }
    const VOR = VOX(), rids = dnRepIds(origin, draft.dn.school);
    if (VOR && !Snd.muted && !fast()) { VOR.load(null, rids); await VOR.wait(rids[0], 1200); }
    const tag = $('.dn-bug', ui); if (tag) { tag.querySelector('b').textContent = 'POST-DRAFT INTERVIEW'; tag.querySelector('span').textContent = String(dn.team.abbr || ''); retrigger(tag, 'swap'); }
    if (D) { D.pose('r', 'ask', 'r', 'ask'); D.flashes(1); }
    await say(S.q[0], { who: IV_REP });
    // the broadcast camera goes tight: you fill the frame, the room melts into soft light, the mic comes in low
    if (live) {
      D.pose('r', 'mic', 'r', 'mic');
      D.follow({ who: 'y', off: [0.3, 'head-0.55', 3.4], toff: [-0.17, 'head-0.78', 0], w: 1.36, creep: 0.012, minW: 1.2 }, 1.5);
      D.dof(1); D.mic('ask');
      setTimeout(() => { if (D.mounted()) D.show('r', false); }, DN.skip ? 0 : 750);   // the reporter is out of the tight frame: only the hand and mic stay
      await dsleep(900);
    }
    for (let i = 1; i < S.q.length; i++) await say(S.q[i], { who: IV_REP });
    if (D) D.mic('answer');
    await dsleep(650);
    // the answer types by itself and never finishes: the flash takes the screen while the words are still coming
    const white = dnWhite(), segs = [];
    S.a.forEach(sg => {
      if (sg && sg.cut) segs.push({ fx: () => white.go() });
      else if (sg && sg.pose) segs.push({ fx: () => D && D.pose('y', sg.pose, 'r', S.talk) });
      else segs.push(sg);
    });
    DN.locked = true;
    say(segs, { who: me, hold: true }).then(() => white.go());   // (if he ever ran out of words, fade anyway)
    const el = await white.done;
    if (DN.stopLine) DN.stopLine();   // he is still mid-sentence: the words just stop under the white
    DN.locked = false;
    await dsleep(700);
    return el;
  }
  function myTeamFallback() { return { id: 'dun', abbr: 'DUN', city: 'Dunmore', name: 'Lanterns', primary: '#ff5a4e', secondary: '#f4f1ff', emblem: 0 }; }
  function dnFinish(white, tres) {
    const dn = draft.dn.result || {}, bi = buildInfo(), name = (draft.name || '').trim() || 'Rookie';
    const o = { name, number: draft.number, position: draft.position, look: Object.assign({}, draft.look), origin: draft.dn.origin || 'normal',
      attrs: bi.has ? Object.assign({}, bi.attrs) : undefined, draft: { teamId: dn.team && dn.team.id, pick: dn.pick, school: draft.dn.school || null } };
    if (tres && tres.flash && typeof tres.flash === 'object') o.flash = tres.flash;   // v20: what the flashback left you with
    let st = null;
    try { st = sim('newCareer', o); } catch (e) { console.error(e); }
    if (!st) { toast('Could not start a career', 'bad'); return; }
    const D = DNA(); if (D) D.unmount();
    if (window.HR && window.HR.Voice) { window.HR.Voice.stop(0); window.HR.Voice.level(1); }
    scene('sleep', false);
    document.body.classList.remove('draftnight'); tutMus = false;
    state = st; state.arrival = { tid: null, how: 'draft' }; if (Tr()) Tr().begin(state); save(); draft = null; tab = 'today';
    holdStop(); document.body.classList.remove('building');
    DN.locked = false;
    if (white && white.isConnected) {   // the white screen lifts off the first day of the career
      goHub('today');
      requestAnimationFrame(() => { white.classList.add('fade'); setTimeout(() => white.remove(), 1500); });
      setTimeout(() => { Snd.play('perfect'); toast(`Welcome to the ${teamName(myTeam())}!`, 'good'); }, 900);
      return;
    }
    Snd.play('perfect'); flash('#ffd23f');
    goHub('today');
    setTimeout(() => toast(`Welcome to the ${teamName(myTeam())}!`, 'good'), 350);
  }
  function dnAct(kind, arg) {
    if (kind === 'origin') {
      const og = $('#og', ui); if (!og || og.classList.contains('out') || !DN_ORG[arg]) return;
      $$('.og-card', ui).forEach(b => { b.classList.toggle('on', b.dataset.arg === arg); b.classList.toggle('dim', b.dataset.arg !== arg); });
      DN.pick = arg; Snd.play(arg === 'c_chosen' ? 'shimmer' : 'tap');
      const o = DN_ORG[arg], dt = $('#og-detail', ui);
      if (dt) { dt.style.setProperty('--c', OGC[arg].a); dt.className = 'og-detail o-' + arg;
        dt.innerHTML = `<div class="og-dh"><b>${ORG_FULL[arg]}</b><small>${esc(o.sub)}</small></div><p>${esc(o.desc)}</p><ul>${o.fx.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`; retrigger(dt, 'show'); }
      const b = $('#dn-go-b', ui); if (b) { b.classList.remove('off'); b.style.setProperty('--c', OGC[arg].a); b.innerHTML = `GO WITH ${esc(ORG_FULL[arg])}`; }
      return;
    }
    if (kind === 'go') {
      if (!DN.done || !draft || !draft.dn) return;
      const step = draft.dn.step;
      if (step === 'origin') { if (!DN.pick) { Snd.play('bad'); toast('Pick an origin first', 'bad'); return; } const v = DN.pick; DN.pick = null; DN.done(v); return; }
      if (step === 'build') {
        const bi = buildInfo(), o = buildOvr(bi);
        if (bi.left > 0 && (o == null || o < bi.ovrCap) && draft.warn !== 'pts') { draft.warn = 'pts'; Snd.play('bad'); toast(`You still have ${bi.left} points. Tap again and they go into the ratings you already raised.`, 'bad'); return; }
        draft.warn = null;
      }
      if (step === 'name' && !(draft.name || '').trim()) { Snd.play('bad'); toast('Enter your name first', 'bad'); const inp = $('#cr-name', ui); if (inp) { retrigger(inp, 'err'); inp.focus(); } return; }
      if ($('#dn-go-b', ui) && $('#dn-go-b', ui).classList.contains('off') && step === 'board') return;
      Snd.play('tap'); DN.done(true);
    }
  }
  let sceneQ = 0;
  function queueSceneUpdate() {
    if (sceneQ) return;
    sceneQ = requestAnimationFrame(() => { sceneQ = 0; if (draft) scene('update', { look: Object.assign({}, draft.look), kit: draftKit() }); });
  }
  // ---------------------------------------------------------------- BUILD (v16, Shine): the 2K-style builder
  // The build is your player at 99 OVR. Every rating starts at the floor (25); the body (height, weight, wingspan)
  // only decides how high each one may go, it never gives a rating. draft.want = the rating points the user put on
  // top of the floor. The budget (HR.Sim.BUILD.budget attribute points) is the other limit: a point costs more the
  // higher the rating it buys. bi.attrs = the build, bi.start = the rookie it is drafted as (60 OVR, Chosen One 70).
  const BLD = () => S4().BUILD || { budget: 850, min: 25 };
  const ptCost = x => { const c = simQ('pointCost', x); return c != null && isFinite(+c) && +c > 0 ? +c : 1; };
  const costTo = v => { const T = BLD().costTo; if (Array.isArray(T) && T[v] != null) return T[v]; let s = 0; for (let x = (BLD().min || 25) + 1; x <= v; x++) s += ptCost(x); return s; };
  function buildInfo() {
    const pos = draft.position, L = Object.assign({}, draft.look), keys = AK(), B = BLD(), min = B.min || 25;
    const org = (draft.od && draft.od.origin) || 'normal', rules = simQ('createRules', org) || {};
    const pool = Math.max(1, Math.round(+rules.pool || +B.budget || 850)), startOvr = Math.round(+rules.startOvr || 60);
    const b = {}, cap = {}, v = {}, sp = {}, want = draft.want || (draft.want = {});
    let used = 0;
    keys.forEach(k => {
      b[k] = min;
      let c = simQ('createCap', pos, L, k, org);
      c = c == null || !isFinite(+c) ? 99 : clamp(Math.round(+c), min, 99);
      cap[k] = c;
      sp[k] = clamp(Math.round(+want[k] || 0), 0, c - min); v[k] = min + sp[k]; used += costTo(v[k]);
    });
    for (let g = 0; g < 2000 && used > pool; g++) {   // over the budget (an older draft): trim the highest ratings
      let big = null; keys.forEach(k => { if (v[k] > min && (!big || v[k] > v[big])) big = k; });
      if (!big) break; used -= ptCost(v[big]); v[big]--; sp[big]--;
    }
    const left = pool - used, full = !keys.some(k => v[k] < cap[k] && ptCost(v[k] + 1) <= left);
    const start = simQ('buildStart', v, startOvr) || v;
    // the rookie preview only means something once most of the build exists
    return { pos, look: L, org, base: b, cap, car: cap, attrs: v, spend: sp, start, prev: full || used >= pool * 0.85, pool, used, left, full, has: true, ovrCap: 99, startOvr,
      pot: full ? 99 : clamp(Math.round(25 + 74 * used / pool), 25, 98) };
  }
  // the builder's OVR meter: 25 with nothing spent, 99 once the build is finished
  function buildOvr(bi) { return bi && bi.pot != null ? bi.pot : null; }
  // the finished build as a player (what the commissioner calls you, what the stage tag shows)
  function buildFake(bi) {
    const a = simQ('buildArch', bi.attrs, bi.look, bi.pos, bi.org) || undefined;
    return { name: draft.name, position: bi.pos, pos: bi.pos, look: bi.look, attrs: bi.attrs, age: 19, archetype: a, potential: a };
  }
  const aAn = w => /^[AEIOU8]/i.test(String(w || '')) ? 'an' : 'a';
  const rookieFake = bi => ({ name: draft.name, position: bi.pos, pos: bi.pos, look: bi.look, attrs: bi.start, age: 19 });
  // build rows: short labels (the group header gives the context) so the cap + body chip always fit at 360px
  const BLAB = { inside: 'Inside', three: 'Three', pass: 'Passing', perD: 'Perimeter', intD: 'Interior', reb: 'Rebound' };
  const bpct = v => clamp((v - 25) / 74, 0, 1) * 100;   // the bar runs from 25 to 99
  function buildFx(look, org) {
    const e = simQ('buildEffects', Object.assign({}, look, { wingspanIn: wsOf(look) }), org);
    return e && typeof e === 'object' ? e : null;
  }
  function renderBuild() {
    const el = $('#cr-build', ui); if (!el) return;
    const G = AGROUPS(), bC = BLD().costs || { established: 4, elite: 6, establishedAt: 72, eliteAt: 88 };
    el.classList.add('bd16');
    el.innerHTML = `<div class="bd-head" id="bd-head">
        <div class="bd-pts"><small>POINTS LEFT</small><b id="bd-left">0</b><span class="bd-pbar"><i id="bd-pbar"></i></span></div>
        <div class="bd-arch" id="bd-arch"></div>
        <div class="ovrb bd-ovr" id="bd-ovr"><b>-</b><small>OF 99</small></div>
      </div>
      <div class="bd-how" id="bd-how"></div>
      <div class="bd-body" id="bd-body"></div>
      <div class="bd-tools">
        <button class="btn sm teal" data-act="bdFill">${ico('star', 'sm')}<span>SPREAD THE REST EVENLY</span></button>
        <button class="btn sm" data-act="bdReset">${glyph('arrowL')}<span>RESET</span></button>
      </div>
      <div class="bd-legend"><span><i class="lg-now"></i>ON DRAFT NIGHT</span><span><i class="lg-pot"></i>EARNED LATER</span><span><s></s>BODY LIMIT</span></div>
      ${Object.keys(G).map(g => `<div class="bd-grp" style="--gc:${GCOL[g] || '#9d97c9'}"><div class="bd-gh">${ico(GICON[g] || G[g][0], 'sm')}<span>${esc(g.toUpperCase())}</span><b id="bdg-${esc(g)}"></b></div>
        ${G[g].map(k => `<div class="bd-row" id="bd-${k}">
          <span class="bd-ic">${ico(k)}</span>
          <div class="bd-mid"><div class="bd-lab"><span>${esc(BLAB[k] || lab4(k))}</span><small id="bdc-${k}"></small></div>
            <div class="bd-bar" data-drag="${k}" role="slider" aria-label="${esc(ALAB(k))}" aria-valuemin="25"><i class="bb"></i><i class="bs"></i><s></s><u></u></div></div>
          <b class="bd-v" id="bdv-${k}"></b>
          <button class="btn sq bd-b mn" data-hold="-1" data-k="${k}" aria-label="${esc(ALAB(k))} down">−</button>
          <button class="btn sq bd-b pl" data-hold="1" data-k="${k}" aria-label="${esc(ALAB(k))} up">+<small id="bdp-${k}"></small></button>
        </div>`).join('')}</div>`).join('')}
      <div class="bd-facts" id="bd-facts"></div>
      <p class="dim sm center bd-foot">Drag a bar or hold − / +. Every rating starts at 25: your height, weight and wingspan only set how high each one can go. A point costs 1 while a rating is Developing, ${bC.established} once it is Established (${bC.establishedAt}+) and ${bC.elite} once it is Elite (${bC.eliteAt}+), so every 99 is paid for somewhere else. You are drafted as the young version of this player and grow into the rest.</p>`;
  }
  function updateBuild(bi, changedKey) {
    bi = bi || buildInfo();
    const el = $('#cr-build', ui); if (!el) return bi;
    const keys = AK(), fake = buildFake(bi), arch = archOf(fake), rk = archOf(rookieFake(bi)), G = AGROUPS();
    const lf = $('#bd-left', ui); lf.textContent = bi.left;
    $('#bd-head', ui).classList.toggle('done', bi.full);
    $('.bd-pts small', ui).textContent = bi.full ? (bi.left ? 'BUILD DONE' : 'ALL SPENT') : 'POINTS LEFT';
    $('#bd-pbar', ui).style.width = (bi.left / bi.pool * 100) + '%';
    const ob = $('#bd-ovr', ui);
    if (ob) { ob.style.setProperty('--oc', statColor(bi.pot)); $('b', ob).textContent = bi.pot; $('small', ob).textContent = bi.full ? 'OVR' : 'OF 99'; ob.classList.toggle('capd', bi.full); }
    const changed = draft.prevArch && draft.prevArch !== arch.name;
    $('#bd-arch', ui).innerHTML = `<div class="bd-at"><small>AT 99 OVR</small>${tierTag(arch)}</div>
      <div class="bd-an ${nameLen(arch.name)} ${changed ? 'pop' : ''}">${esc(arch.name)}</div>
      <div class="bd-pot"><small>DRAFTED AT</small>${glyph('arrowR', '#ffd23f')}<b>${bi.startOvr} OVR</b></div>`;
    $('#bd-arch', ui).className = `bd-arch t${arch.tier || 0}`;
    const hw = $('#bd-how', ui);
    if (hw) hw.innerHTML = bi.full ? `<b>Build complete.</b> You are drafted as the <b>${bi.startOvr} OVR</b> version of this player (${esc(aAn(rk.name))} <b>${esc(rk.name)}</b>) and earn the rest.`
      : `Build the player you will be at <b>99 OVR</b>. You are drafted as the <b>${bi.startOvr} OVR</b> version of him and earn the rest.`;
    $('#bd-facts', ui).innerHTML = archFacts(fake, arch, { cls: 'bd', short: true, max: 3, mine: true });
    const fx = buildFx(bi.look, bi.org), L = bi.look, bb = $('#bd-body', ui);
    if (bb) {   // what this body does to the caps, against a neutral 6'6" frame: the three biggest gains and losses
      const e = fx || {}, srt = keys.slice().sort((x, y) => (e[y] || 0) - (e[x] || 0));
      const up = srt.filter(k => (e[k] || 0) >= 3).slice(0, 3), dn = srt.slice().reverse().filter(k => (e[k] || 0) <= -3).slice(0, 3);
      const chip = (k, c) => `<span class="${c}">${e[k] > 0 ? '+' : '−'}${Math.abs(e[k])} ${esc(SHORT[k] || lab4(k))}</span>`;
      bb.className = 'bd-body ' + (up.length || dn.length ? 'h-fx' : 'h-even');
      bb.innerHTML = up.length || dn.length ? `<p><b>${ht(L.heightIn)}, ${L.weightLb} lb, ${ht(wsOf(L))} wingspan sets your caps:</b> ${up.map(k => chip(k, 'up')).concat(dn.map(k => chip(k, 'dn'))).join(' ')}</p>`
        : `<p><b>Neutral frame:</b> <span>no rating is capped much higher or lower than average.</span></p>`;
    }
    keys.forEach(k => {
      const row = $('#bd-' + k, ui); if (!row) return;
      const v = bi.attrs[k], c = bi.cap[k], s0 = bi.prev ? Math.min(v, bi.start[k] != null ? bi.start[k] : v) : v, nc = v < c ? ptCost(v + 1) : 0;
      const bar = $('.bd-bar', row), bars = bar.children;
      bar.style.setProperty('--c', statColor(v)); bar.setAttribute('aria-valuenow', v); bar.setAttribute('aria-valuemax', c);
      bars[0].style.width = bpct(s0) + '%';
      bars[1].style.left = bpct(s0) + '%'; bars[1].style.width = Math.max(0, bpct(v) - bpct(s0)) + '%';
      bars[2].style.left = bpct(c) + '%'; bars[2].style.width = (100 - bpct(c)) + '%';
      bars[3].style.left = bpct(c) + '%';
      const vb = $('#bdv-' + k, ui); vb.textContent = v; vb.style.color = v > 25 ? statColor(v) : '';
      $('#bdc-' + k, ui).innerHTML = `${bi.prev && v > 25 ? `<em>DRAFT ${s0} · </em>` : ''}MAX ${c}${fx ? fxChip(fx[k] || 0) : ''}`;
      row.classList.toggle('sp', v > 25); row.classList.toggle('capped', v >= c);
      $('.mn', row).classList.toggle('off', v <= 25);
      $('.pl', row).classList.toggle('off', v >= c || nc > bi.left);
      const pc = $('#bdp-' + k, ui); if (pc) pc.textContent = nc > 1 ? nc : '';
    });
    Object.keys(G).forEach(g => { const e = $('#bdg-' + g, ui); if (e) { const n = G[g].reduce((s, k) => s + costTo(bi.attrs[k]), 0); e.textContent = n ? n + ' PTS' : ''; } });
    if (changed) { Snd.play('coin'); }
    draft.prevArch = arch.name;
    const cp = $('#cs-pts', ui); if (cp) { cp.textContent = bi.full ? '' : bi.left; cp.classList.toggle('zero', bi.full); }
    if (changedKey) { const r = $('#bd-' + changedKey, ui); if (r) retrigger(r, 'tick'); }
    return bi;
  }
  // set one rating of the build (a drag, a tap on the bar, − / +). Going up stops at the body's cap or when the points
  // run out. Returns { v, why } where why says what stopped it short ('cap' | 'pts' | null).
  function buildSet(k, target, bi) {
    bi = bi || buildInfo();
    const cur = bi.attrs[k], want = clamp(Math.round(target), 25, 99);
    let v = cur, why = null;
    if (want > cur) {
      let left = bi.left;
      while (v < want) {
        if (v >= bi.cap[k]) { why = 'cap'; break; }
        const c = ptCost(v + 1); if (c > left) { why = 'pts'; break; }
        left -= c; v++;
      }
    } else v = want;
    if (v !== cur) { draft.want = Object.assign({}, bi.spend); draft.want[k] = v - 25; }
    return { v, cur, why, cap: bi.cap[k] };
  }
  function buildAfter(k, bi0) {
    if (draft.warn) { draft.warn = null; renderGo(); }
    const nb = updateBuild(null, k); updateStageTag(nb);
    if (nb.full !== bi0.full) { if (nb.full) retrigger($('#bd-head', ui), 'bump'); renderGo(); }
    return nb;
  }
  // one press of − / +: returns false when nothing more can happen (stops a held repeat)
  function buildStep(k, d, first) {
    const bi = buildInfo(), r = buildSet(k, bi.attrs[k] + d, bi);
    if (r.v === r.cur) {
      if (first && d > 0) {
        Snd.play('bad');
        if (r.why === 'cap') { toast(`${ALAB(k)} tops out at ${r.cap} for this body`, 'bad'); retrigger($('#bd-' + k, ui), 'err'); }
        else { toast(bi.left > 0 ? `That point costs ${ptCost(r.cur + 1)} and you have ${bi.left}. Take some from another rating.` : 'No points left. Take some from another rating first.', 'bad'); retrigger($('#bd-head', ui), 'err'); }
      } else if (first) retrigger($('#bd-' + k, ui), 'err');
      return false;
    }
    Snd.play('tick');
    buildAfter(k, bi);
    return true;
  }
  // dragging a bar: the finger sets the rating. A touch only starts changing it once it has moved sideways (so a
  // scroll that starts on a bar never changes a rating); a tap sets it where it landed.
  const bdrag = { k: null, el: null, id: null, x0: 0, y0: 0, live: false, last: 0, why: null };
  function bdValue(e) { const r = bdrag.el.getBoundingClientRect(); return 25 + Math.round(clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1) * 74); }
  function bdApply(e) {
    const bi = buildInfo(), r = buildSet(bdrag.k, bdValue(e), bi);
    bdrag.why = r.why;
    if (r.v === r.cur) return;
    const now = performance.now(); if (now - bdrag.last > 45) { Snd.play('tick'); bdrag.last = now; }
    buildAfter(bdrag.k, bi);
  }
  function bdDown(e) {
    const el = e.target && e.target.closest && e.target.closest('[data-drag]');
    if (!el || !ui || !ui.contains(el) || !draft || (e.button != null && e.button > 0)) return;
    bdrag.k = el.dataset.drag; bdrag.el = el; bdrag.id = e.pointerId; bdrag.x0 = e.clientX; bdrag.y0 = e.clientY; bdrag.why = null;
    bdrag.live = e.pointerType !== 'touch';
    el.classList.add('drag');
    if (bdrag.live) { try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } bdApply(e); }
  }
  function bdMove(e) {
    if (!bdrag.k || e.pointerId !== bdrag.id) return;
    if (!bdrag.live) {
      const dx = Math.abs(e.clientX - bdrag.x0), dy = Math.abs(e.clientY - bdrag.y0);
      if (dx < 6 || dx < dy) return;
      bdrag.live = true; try { bdrag.el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    bdApply(e);
  }
  function bdUp(e) {
    if (!bdrag.k || (e && e.pointerId !== bdrag.id)) return;
    const k = bdrag.k, el = bdrag.el;
    if (e && e.type === 'pointerup' && !bdrag.live && Math.abs(e.clientX - bdrag.x0) < 8 && Math.abs(e.clientY - bdrag.y0) < 8) bdApply(e);   // a tap
    if (el) el.classList.remove('drag');
    if (e && e.type === 'pointerup' && bdrag.why === 'pts') { const bi = buildInfo(); if (!bi.full || bi.attrs[k] < bi.cap[k]) { toast('Out of points. Lower another rating to go higher.', ''); retrigger($('#bd-head', ui), 'err'); } }
    bdrag.k = null; bdrag.el = null; bdrag.id = null; bdrag.live = false;
  }
  // press-and-hold repeat for the build buttons. A tap steps once on release (so a scroll that starts on a button
  // never changes a rating); holding past 320ms starts repeating, faster the longer you hold. Keyboard clicks step once.
  const hold = { t: 0, b: null, n: 0 };
  function holdStop() { clearTimeout(hold.t); hold.t = 0; if (hold.b) hold.b.classList.remove('held'); hold.b = null; hold.n = 0; }
  function holdStart(e) {
    const b = e.target && e.target.closest && e.target.closest('[data-hold]');
    if (!b || !ui || !ui.contains(b) || (e.button != null && e.button > 0)) return;
    holdStop();
    const k = b.dataset.k, d = +b.dataset.hold;
    hold.b = b; b.classList.add('held');
    const step = () => {
      if (hold.b !== b) return;
      const ok = buildStep(k, d, hold.n === 0); hold.n++;
      if (!ok) { holdStop(); return; }
      hold.t = setTimeout(step, Math.max(35, 110 - hold.n * 7));
    };
    hold.t = setTimeout(step, 320);
  }
  function holdEnd(e) {
    const b = hold.b; if (!b) return;
    if (e.type === 'pointerup' && hold.n === 0) { const k = b.dataset.k, d = +b.dataset.hold; holdStop(); buildStep(k, d, true); return; }
    holdStop();
  }
  function updateStageTag(bi) {
    if (!draft || !$('#cr-tag', ui)) return;
    bi = bi || buildInfo();
    const L = draft.look, arch = archOf(rookieFake(bi)), pot = archOf(buildFake(bi));
    $('#cr-tag', ui).innerHTML = `<span class="tag ct-arch">${esc(arch.name)}${pot && pot.name !== arch.name ? `${glyph('arrowR', '#ffd23f')}<em>${esc(pot.name)}</em>` : ''}</span><span class="tag gold">${ht(L.heightIn)} · ${L.weightLb} LB · WS ${ht(wsOf(L))}</span>`;
  }
  function setStep(step, quiet) {
    if (!draft) return;
    draft.step = step === 'build' ? 'build' : 'look';
    const c = $('#create', ui); if (!c) return;
    c.classList.toggle('st-build', draft.step === 'build');
    document.body.classList.toggle('building', draft.step === 'build');
    $('#cs-look', ui).classList.toggle('on', draft.step === 'look');
    $('#cs-build', ui).classList.toggle('on', draft.step === 'build');
    draft.warn = null;
    refreshCreate();
    c.scrollTop = 0;
    if (!quiet && draft.step === 'build') { const h = $('#bd-head', ui); retrigger(h, 'bump'); }
  }
  function renderGo() {
    const el = $('#cr-go', ui); if (!el || !draft) return;
    const bi = draft.step === 'build' ? buildInfo() : null;
    if (draft.step !== 'build') {
      el.className = 'cr-go';
      el.innerHTML = `<button class="btn big gold" data-act="crStep" data-arg="build">${glyph('star', '#14122b')}<span>NEXT: BUILD</span>${glyph('arrowR', '#14122b')}</button>`;
      return;
    }
    if (draft.warn === 'pts' && !bi.full) {
      el.className = 'cr-go warn';
      el.innerHTML = `<p class="cr-warn">${ico('star', 'sm')}<span>You still have <b>${bi.left}</b> point${bi.left === 1 ? '' : 's'}. Start anyway? They go into the ratings you already raised.</span></p>
        <div class="cr-gorow"><button class="btn teal" data-act="crSpend">SPEND THEM</button><button class="btn gold" data-act="startCareer" data-arg="force">START ANYWAY</button></div>`;
      return;
    }
    el.className = 'cr-go two';
    el.innerHTML = `<button class="btn sq cr-back" data-act="crStep" data-arg="look" aria-label="Back to body and look">${glyph('arrowL')}</button>
      <button class="btn big gold ${bi.full ? 'ready' : ''}" data-act="startCareer">${glyph('star', '#14122b')}<span>START CAREER</span></button>`;
  }
  function refreshCreate() {
    if (!draft || !$('#cr-pf', ui)) return;
    const L = draft.look, C = spr('HAIR_COLORS', []);
    const ph = physOf(L, (buildInfo() || {}).attrs, draft.position);
    const sel = { btype: ph.build, pos: draft.position, skin: String(L.skin), hc: String(C.indexOf(L.hairColor)), hb: String(HEADBANDS.indexOf(L.headband)), shoe: String(SHOES.indexOf(L.shoes)) };
    $$('[data-group]', ui).forEach(gr => $$('[data-arg]', gr).forEach(b => b.classList.toggle('on', b.dataset.arg === sel[gr.dataset.group])));
    $('#cr-num', ui).textContent = draft.number;
    $('#cr-hair', ui).textContent = LKS() ? lookName(L, 'hair') : String(L.hair).toUpperCase();
    lookNames(L, $('.cg-look', ui) || ui);
    $('#cr-pf', ui).src = portraitURL(L, draftKit());
    // body
    const hr = $('#cr-ht', ui), wr = $('#cr-wt', ui);
    if (+hr.value !== L.heightIn) hr.value = L.heightIn;
    if (+wr.value !== L.weightLb) wr.value = L.weightLb;
    hr.style.setProperty('--p', ((L.heightIn - H_MIN) / (H_MAX - H_MIN) * 100) + '%');
    wr.style.setProperty('--p', ((L.weightLb - W_MIN) / (W_MAX - W_MIN) * 100) + '%');
    $('#cr-htv', ui).textContent = ht(L.heightIn);
    $('#cr-wtv', ui).textContent = L.weightLb + ' LB';
    $('#cr-hts', ui).textContent = L.heightIn >= 83 ? 'TOWER' : L.heightIn >= 80 ? 'TALL' : L.heightIn >= 76 ? 'AVERAGE' : 'SMALL';
    $('#cr-wts', ui).textContent = BODY_LAB[ph.build];
    const cp = $('#cr-phys', ui); if (cp) cp.innerHTML = physRow(ph, 'cr') + `<p class="ph-note">Lighter and leaner = faster. Heavier and thicker = stronger (screens, post-ups, boxing out, finishing through contact).</p>`;
    const sr = $('#cr-ws', ui);
    if (sr) {
      const [lo, hi] = wsRange(L.heightIn), wv = clamp(wsOf(L), lo, hi), a = wv - L.heightIn;
      L.wingspanIn = wv;
      sr.min = lo; sr.max = hi; if (+sr.value !== wv) sr.value = wv;
      sr.style.setProperty('--p', ((wv - lo) / (hi - lo) * 100) + '%');
      sr.style.setProperty('--avg', ((L.heightIn + WS_DEF - lo) / (hi - lo) * 100) + '%');
      $('#cr-wsv', ui).innerHTML = `${ht(wv)}<i class="ape aw-${apeWord(a).toLowerCase()}">${apeTxt(a)}</i>`;
      const ws = $('#cr-wss', ui); ws.textContent = apeWord(a); ws.className = 'aw-' + apeWord(a).toLowerCase();
    }
    const bn = $('#cr-bodynote', ui); if (bn) bn.innerHTML = hintHTML(L, draft.position);
    // the live build (re-based on the current body/position)
    const bi = buildInfo(), fake = buildFake(bi), arch = archOf(rookieFake(bi));
    const card = $('#cr-arch', ui);
    card.className = `card cr-arch t${arch.tier || 0}`;
    card.innerHTML = `<div class="ar-top"><small>DRAFTED AS</small>${tierTag(arch)}<span class="tag ovr-t">OVR ${bi.startOvr}</span></div>
      <div class="ar-name ${nameLen(arch.name)}">${esc(arch.name)}</div>
      ${potLine(fake, arch, { cls: 'cr', label: 'AT 99 OVR' })}
      <button class="btn cr-tobuild ${bi.full ? 'teal' : 'gold'}" data-act="crStep" data-arg="build">${bi.full ? `${ico('check', 'sm')}<span>BUILD DONE · EDIT</span>` : `<b>${bi.left}</b><span>POINTS TO SPEND</span>`}${glyph('arrowR', bi.full ? '#f4f1ff' : '#14122b')}</button>`;
    const oc = $('#cr-orig', ui);
    if (oc) { const v = oView(opDraft('create').origin); oc.style.setProperty('--rc', v.color); oc.innerHTML = originCreateHTML(); }
    updateBuild(bi);
    updateStageTag(bi);
    renderGo();
    queueSceneUpdate();
    if (draft.dn) dnStageLook();
  }
  function createAct(kind, arg) {
    const L = draft.look;
    if (kind === 'num') draft.number = (draft.number + +arg + 100) % 100;
    if (kind === 'hair') { if (LKS()) lookStep(L, 'hair', +arg); else { const H = spr('HAIRS', ['buzz']); L.hair = H[(H.indexOf(L.hair) + +arg + H.length) % H.length]; } }
    if (kind === 'pos') { draft.position = arg; if (!draft.bodySet) Object.assign(L, bodyFor(arg)); }
    if (kind === 'ht' || kind === 'wt' || kind === 'ws' || kind === 'btype') draft.bodySet = true;
    if (kind === 'btype') { const nw = simQ('weightForBuild', L.heightIn || 78, arg); if (nw) setBody(L, 'weightLb', nw); }
    if (kind === 'skin') L.skin = +arg;
    if (kind === 'hc') L.hairColor = spr('HAIR_COLORS', ['#1a1a1a'])[+arg];
    if (kind === 'hb') L.headband = HEADBANDS[+arg];
    if (kind === 'shoe') L.shoes = SHOES[+arg];
    if (kind === 'ht') setBody(L, 'heightIn', (L.heightIn || 78) + +arg);
    if (kind === 'wt') setBody(L, 'weightLb', (L.weightLb || 210) + +arg);
    if (kind === 'ws') setBody(L, 'wingspanIn', wsOf(L) + +arg);
    if (kind === 'dice' && draft.dn) {   // v12 draft night: re-roll only the look; body, position, build and the story stay
      const fresh = newDraft(), keep = { heightIn: L.heightIn, weightLb: L.weightLb, wingspanIn: L.wingspanIn };
      draft.look = Object.assign({}, fresh.look, keep); draft.number = fresh.number;
      if (!(draft.name || '').trim()) draft.name = pick(NAMES);
      $('#cr-name', ui).value = draft.name; dnNameChanged();
    } else if (kind === 'dice') {
      const n = draft.name, want = draft.want, od = draft.od; draft = Object.assign(newDraft(), { step: 'look', want, od }); draft.name = n || pick(NAMES); $('#cr-name', ui).value = draft.name;
      setBody(draft.look, 'wingspanIn', draft.look.heightIn + WS_DEF + rint(7) - 3);
      scene('setPose', 'celebrate'); setTimeout(() => scene('setPose', 'dribble'), 1200);
    }
    refreshCreate();
  }
  // 'fill': spread the points that are left evenly (lowest ratings first). 'reset': back to the floor.
  // 'auto' (called when the build step first opens): nothing is suggested, the builder starts empty.
  function buildAct(kind) {
    const bi = buildInfo(); if (!bi.has) return;
    if (kind === 'fill') {
      if (bi.full) { Snd.play('bad'); toast('Every point is already spent', ''); return; }
      const a = Object.assign({}, bi.attrs), n = simQ('completeBuild', a, bi.cap);
      if (n == null) { toast('Could not spread the points', 'bad'); return; }
      draft.want = {}; AK().forEach(k => { draft.want[k] = Math.max(0, Math.round(+a[k] || 25) - 25); });
      Snd.play('perfect'); toast('The rest is spread evenly. Now shape it.', 'good');
    } else if (kind === 'reset') { draft.want = {}; Snd.play('tap'); }
    else return;
    draft.warn = null;
    const nb = updateBuild(); updateStageTag(nb); renderGo();
    $$('.bd-row', ui).forEach((r, i) => setTimeout(() => retrigger(r, 'tick'), i * 18));
  }
  function startCareer(arg) {
    const name = (draft.name || '').trim();
    if (!name) {
      toast('Enter your name first', 'bad');
      if (draft.step !== 'look') setStep('look', true);
      const inp = $('#cr-name', ui); retrigger(inp, 'err'); inp.focus(); const c = $('.create', ui); if (c) c.scrollTop = 0; return;
    }
    const bi = buildInfo();
    if (bi.has && !bi.full && arg !== 'force') {
      if (draft.step !== 'build') setStep('build', true);
      draft.warn = 'pts'; renderGo(); Snd.play('bad'); retrigger($('#cr-go', ui), 'bump'); return;
    }
    let st = null;
    const look = Object.assign({}, draft.look), o = { name, number: draft.number, position: draft.position, look, origin: (draft.od && draft.od.origin) || 'normal' };
    if (bi.has) o.attrs = Object.assign({}, bi.attrs);
    try { st = sim('newCareer', o); } catch (e) { console.error(e); }
    if (!st) { toast('Could not start a career', 'bad'); return; }
    state = st; state.arrival = { tid: null, how: 'start' }; if (Tr()) Tr().begin(state); save(); draft = null; tab = 'today';
    holdStop(); document.body.classList.remove('building');
    Snd.play('perfect'); flash('#ffd23f');
    goHub('today');
    setTimeout(() => toast(`Welcome to the ${teamName(myTeam())}!`, 'good'), 350);
  }

  // ------------------------------------------------------------------ HUB
  // v148 (Shine: "the tabs and the scrolling isn't the best idea", then "in the locker room, in the city", then "something
  // like the second one"): SWIPE. The bar at the bottom is HOME, PLAYER, a big PLAY, TEAM and LEAGUE. Each one is a LANE: a row
  // of stops you swipe through sideways, every stop one screen. The strip under the top bar says which one you are on, what is
  // on either side of it, and opens the whole list. Behind it all is the room you are in (hubStage).
  // `tab` is the place you are in ('today' is home), `page` the page of it that is open (null: the place itself).
  // A place: { lab, c (its colour), front(), tiles(), pages: { id: [name, html(), { stage }] } }, or { lab, solo() } when the
  // whole place is one page. A stop is 'city' or 'player:stats'. The commissioner has places of his own (CM_PLACES).
  let page = null;
  const PLACES = {
    today: { lab: 'TODAY', front: homeHTML, pages: { next: ['SCOUTING', pgNext] } },
    player: { lab: 'CARD', c: '#ff5a4e', front: cardHTML, pages: {
      ratings: ['RATINGS', pgRatings], badges: ['BADGES', badgeCard], game: ['MY GAME', pgMyGame], stats: ['STATS', myStatsHTML],
      career: ['CAREER', careerHTML], deals: ['DEALS', pgDeals], settings: ['SETTINGS', pgSettings] } },
    team: { lab: 'TEAM', c: '#e0a63a', pages: {
      roster: ['ROSTER', pgRoster], playbook: ['PLAYBOOK', () => identityCard(myTeam(), identityOf(myTeam()))], coach: ['COACH', () => relCard() + coachCard(myTeam())],
      gm: ['GM OFFICE', () => gmCard(myTeam()) + marketCard(myTeam()), { stage: 'office' }], pay: ['PAYROLL', () => financeCard(myTeam(), true), { stage: 'office' }], history: ['HISTORY', pgTeamHistory] } },
    league: { lab: 'LEAGUE', c: '#7a5cff', pages: {
      playoffs: ['PLAYOFFS', () => { const V = simQ('playoffView', state); return V ? bracketPages(V) : none('The bracket is set when the season ends.'); }], standings: ['STANDINGS', pgStandings], leaders: ['LEADERS', pgLeaders], stars: ['BEST 25', pgBest], players: ['PLAYERS', cmPlayers],
      moves: ['MOVES', pgMoves], draft: ['DRAFT', pgDraft], history: ['HISTORY', () => HY().history()], records: ['RECORDS', () => HY().records()], hall: ['HALL', pgHall] } },
    city: { lab: 'CITY', c: '#2ea8ff', front: cityFront, tiles: cityTiles },
    tv: { lab: 'TV', c: '#ff8a1f', front: tvFront, tiles: tvTiles, pages: { news: ['NEWS', () => subPages('tv', [['news', 'NEWS', pgNews()], ['desk', 'THE DESK', dynCard()]])] } },
    park: { lab: 'PARK', c: '#2ec4b6', front: () => '<p class="hb-say">No coaches, no contracts. Just hoop.</p>', tiles: parkTiles },
  };
  // the lanes: which stops, in which order. The bracket leads its lane while there is one
  function LANES() {
    const L = ['standings', 'leaders', 'stars', isCm() ? '' : 'players', FOc() ? 'moves' : '', 'draft', 'history', 'records', 'hall'].filter(Boolean).map(k => 'league:' + k); if (simQ('playoffView', state)) L.unshift('league:playoffs');
    if (isCm()) return { today: ['today', 'scores', 'add', 'tv', 'settings'], teams: ['teams'], players: ['players'], league: L };
    return { today: ['today', 'today:next', 'city', 'tv', 'tv:news', 'park'], player: ['player', 'ratings', 'badges', 'game', 'stats', 'career', 'deals', 'settings'].map((k, i) => i ? 'player:' + k : k),
      team: ['roster', 'playbook', 'coach', 'gm', 'pay', 'history'].map(k => 'team:' + k), league: L };
  }
  const hubAt = () => page ? tab + ':' + page : tab;
  // where you are: { id, list, i }. A page that is in no lane right now (the bracket in July) counts as its lane's first stop
  function laneAt(a) { a = a || hubAt(); const X = LANES(), id = Object.keys(X).find(k => X[k].includes(a)) || (X[a.split(':')[0]] ? a.split(':')[0] : 'today'); return { id, list: X[id], i: Math.max(0, X[id].indexOf(a)) }; }
  const stopName = a => { const [t, k] = a.split(':'), P = placesOf()[t]; return k ? P.pages[k][0] : P.lab; };
  const none = t => `<div class="card dim center">${t}</div>`;
  const placesOf = () => isCm() ? CM_PLACES : PLACES;
  const OLD_AT = { career: 'player:career', shop: 'city', home: 'today', office: 'team:gm', 'office:gm': 'team:gm', 'office:pay': 'team:pay', 'player:profile': 'player:game', stars: 'league:stars', 'tv:desk': 'tv:news' };   // names from when there were tabs
  // go stand somewhere: 'team' or 'player:stats'. False when there is no such place
  function setPlace(a) {
    a = OLD_AT[a] || String(a || 'today'); if (LANES()[a]) a = LANES()[a][0];   // 'team' is the first stop of its lane
    const [t, k] = a.split(':'), P = placesOf()[t]; if (!P) return false;
    tab = t; page = k && P.pages && P.pages[k] ? k : null; mvN = 12; return !k || !!page;
  }
  const hubLv = () => { const P = placesOf()[tab] || {}; return page || P.solo ? 'page' : tab === 'today' ? 'home' : 'place'; };
  // inside the hub: go there (a new room is built after the page is on the screen, so the tap answers at once). The page comes
  // in from the side it is on
  function openSub(a) {
    if (!$('#hub-body', ui)) return false; swStop(); const A = laneAt(), ok = setPlace(a); if (!ok && !placesOf()[tab]) return false;
    const B = laneAt(), X = Object.keys(LANES()), d = A.id === B.id ? B.i - A.i : X.indexOf(B.id) - X.indexOf(A.id);
    laneClose(); renderTop(); renderTab(false, true, d); return ok;
  }
  // back: to the first stop of the lane, then home
  function hubBack() { const L = laneAt(); openSub(L.i ? L.list[0] : 'today'); }
  function hubStep(d) { const L = laneAt(), a = L.list[L.i + d]; if (!a) return false; Snd.play('tick'); return openSub(a); }

  // ---- the strip and the bar
  function laneHTML() {
    const L = laneAt(), side = d => { const a = L.list[L.i + d], n = a ? esc(stopName(a)) : ''; return `<button class="ln-s ${d > 0 ? 'nx' : 'pv'}" data-act="step" data-arg="${d}" ${a ? '' : 'disabled'} aria-label="${a ? n : 'Nothing on this side'}">${a ? d > 0 ? n + ' ›' : '‹ ' + n : ''}</button>`; };
    return `<div class="lane ${L.list.length > 1 ? '' : 'one'}">${side(-1)}<button class="ln-t" data-act="laneList" aria-label="All pages here"><b>${esc(stopName(L.list.includes(hubAt()) ? L.list[L.i] : hubAt()))}</b>${L.list.length > 1 ? `<span class="dots">${L.list.map((_, i) => `<i class="${i === L.i ? 'on' : ''}"></i>`).join('')}</span>` : ''}</button>${side(1)}</div>`;
  }
  // tap the name: every page of the lane at once, so a far one is two taps away
  function laneClose() { const e = $('#lane-list', ui); if (e) e.remove(); }
  function laneList() {
    if ($('#lane-list', ui)) { laneClose(); return; }
    const L = laneAt(), scr = $('.scr.hub', ui); if (!scr || L.list.length < 2) return;
    const d = document.createElement('div'); d.id = 'lane-list'; d.className = 'lane-list';
    d.innerHTML = `<div>${L.list.map(a => `<button class="btn ${a === hubAt() ? 'on' : ''}" data-act="pg" data-arg="${a}">${esc(stopName(a))}</button>`).join('')}</div>`;
    d.addEventListener('click', e => { if (e.target === d) laneClose(); });
    scr.appendChild(d); Snd.play('tick');
  }
  // the big button: whatever moves your day along
  function dockMain() {
    if (isCm()) { const S = CMS(); return Sim().seasonReady(state) ? ['endSeason', '', ico('trophy'), 'END', 'gold'] : S.phase === 'offseason' ? ['cmSim', 'next', ico('up'), 'NEXT', 'gold'] : ['cmSim', 'night', ico('play'), 'SIM', '']; }
    if (Sim().seasonReady(state)) return ['endSeason', '', ico('trophy'), 'END', 'gold'];
    if (!sim('nextGame', state)) return ['offseason', '', ico('contract'), 'NEXT', 'gold'];
    if (asDue()) { const V = asView(); if (V && !(V.contest && V.game)) return [hubAt() === 'today' ? V.contest ? 'asG' : 'asC' : 'place', 'today', ico('star'), 'STARS', 'gold']; }
    if (offOn()) return hubAt() === 'today' ? ['od', 'sleep', '<i class="moon">🌙</i>', 'SLEEP', 'night'] : ['place', 'today', '<i class="moon">🌙</i>', 'SLEEP', 'night'];   // bed is at home: from anywhere else it takes you there first
    return ['play', '', ico('play'), 'PLAY', state.player.energy < 25 ? 'off' : ''];
  }
  function renderDock() {
    const el = $('#dock', ui); if (!el) return; const on = laneAt().id, sp = isCm() ? 0 : state.player.skillPoints, m = dockMain();
    const b = (k, ic, lab, n) => `<button class="dk ${on === k ? 'on' : ''}" id="tab-${k}" data-act="place" data-arg="${k}" ${on === k ? 'aria-current="page"' : ''}>${ico(ic)}<span>${lab}</span>${n ? `<u>${n}</u>` : ''}</button>`, main = `<button class="dk-play ${m[4]}" data-act="${m[0]}" data-arg="${m[1]}">${m[2]}<span>${m[3]}</span></button>`;
    el.innerHTML = isCm() ? b('today', 'home', 'HOME') + b('teams', 'team', 'TEAMS') + main + b('players', 'player', 'PLAYERS') + b('league', 'trophy', 'LEAGUE')
      : b('today', 'home', 'HOME') + b('player', 'player', 'PLAYER', sp > 0 ? Math.min(99, sp) : '') + main + b('team', 'team', 'TEAM') + b('league', 'trophy', 'LEAGUE');
  }

  // ---- the swipe. The stop next door is drawn off the side of the screen and comes along with your thumb
  let SW = null, swAt = 0;
  function swStop() { if (!SW) return; const B = $('#hub-body', ui); clearTimeout(SW.t); if (SW.peek) SW.peek.remove(); if (B) { B.style.transform = ''; B.style.transition = ''; B.closest('.scr').classList.remove('swiping'); } SW = null; }
  function swFrom(e) {
    if (!document.body.classList.contains('mode-hub') || $('.modal-bg', app) || $('#lane-list', ui)) return false;
    const B = $('#hub-body', ui); if (!B || !(B.contains(e.target) || e.target.closest('.lane'))) return false;
    return !e.target.closest('input[type=range],[data-noswipe]');
  }
  // a table under your thumb that still has something to show on that side moves first; at its edge the page does
  function swTaken(el, dx) { for (let x = el; x && x !== ui; x = x.parentElement) { const m = x.scrollWidth - x.clientWidth; if (m > 4 && /auto|scroll/.test(getComputedStyle(x).overflowX) && (dx < 0 ? x.scrollLeft < m - 2 : x.scrollLeft > 2)) return true; } return false; }
  function swStart(e, x, y) { if (SW && SW.done) return; swStop(); if (swFrom(e)) SW = { x, y, el: e.target, t0: performance.now(), dx: 0, side: 0, lock: 0, w: app.clientWidth || 1 }; }
  function swMove(x, y) {   // true: this is a swipe, the page must not scroll
    if (!SW || SW.done) return false; const dx = x - SW.x, dy = y - SW.y;
    if (!SW.lock) { if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return false; if (Math.abs(dx) < Math.abs(dy) * 1.2 || swTaken(SW.el, dx)) { SW = null; return false; } SW.lock = 1; SW.x = x; $('.scr.hub', ui).classList.add('swiping'); return true; }
    const B = $('#hub-body', ui); if (!B) { SW = null; return false; }
    const side = dx < 0 ? 1 : -1;
    if (side !== SW.side) {
      if (SW.peek) SW.peek.remove(); SW.peek = null; SW.side = side; const L = laneAt(); SW.to = L.list[L.i + side] || null;
      if (SW.to) { const n = document.createElement('div'); n.className = 'hub-body peek'; B.after(n); fillStop(n, SW.to, 'still'); SW.peek = n; }
    }
    SW.dx = SW.to ? dx : dx * 0.22;
    B.style.transform = `translateX(${SW.dx}px)`; if (SW.peek) SW.peek.style.transform = `translateX(${SW.dx + side * SW.w}px)`;
    return true;
  }
  function swEnd() {
    if (!SW || SW.done) return; if (!SW.lock) { SW = null; return; }
    const S0 = SW, B = $('#hub-body', ui), v = Math.abs(S0.dx) / Math.max(1, performance.now() - S0.t0), go = !!S0.to && (Math.abs(S0.dx) > S0.w * 0.3 || (v > 0.3 && Math.abs(S0.dx) > 26)), ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 170;
    swAt = Date.now(); S0.done = 1; if (!B) { SW = null; return; }
    [B, S0.peek].filter(Boolean).forEach(x => { x.style.transition = `transform ${ms}ms cubic-bezier(.2,.8,.3,1)`; });
    B.style.transform = `translateX(${go ? -S0.side * S0.w : 0}px)`; if (S0.peek) S0.peek.style.transform = `translateX(${go ? 0 : S0.side * S0.w}px)`;
    S0.t = setTimeout(() => { if (SW !== S0) return; swStop(); if (go && setPlace(S0.to)) { Snd.play('tick'); renderTop(); renderTab(false, true); } }, ms + 10);
  }
  function swInit() {
    const T = e => e.touches && e.touches[0];
    ui.addEventListener('touchstart', e => { if (e.touches.length > 1) { swStop(); return; } swStart(e, T(e).clientX, T(e).clientY); }, { passive: true });
    ui.addEventListener('touchmove', e => { if (SW && swMove(T(e).clientX, T(e).clientY) && e.cancelable) e.preventDefault(); }, { passive: false });
    ui.addEventListener('touchend', swEnd); ui.addEventListener('touchcancel', swEnd);
    ui.addEventListener('dragstart', e => { if (SW) e.preventDefault(); });   // a mouse on a picture would drag the picture
    let m = 0; ui.addEventListener('mousedown', e => { if (e.button) return; m = 1; swStart(e, e.clientX, e.clientY); });
    addEventListener('mousemove', e => { if (m) swMove(e.clientX, e.clientY); }); addEventListener('mouseup', () => { if (m) { m = 0; swEnd(); } });
    ui.addEventListener('click', e => { if (Date.now() - swAt < 60 || SW && SW.done) { e.stopPropagation(); e.preventDefault(); } }, true);   // the end of a swipe is not a tap
    document.addEventListener('keydown', e => { if (!/^Arrow(Left|Right)$/.test(e.key) || !document.body.classList.contains('mode-hub') || $('.modal-bg', app) || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; hubStep(e.key === 'ArrowRight' ? 1 : -1); });
  }

  function lockerOpts() {
    const o = sceneOpts();
    try {
      const mates = rosterOf(state.player.teamId).filter(p => p && !p.isMe).slice(0, 4).map(p => ({ look: p.look, number: p.number }));
      if (mates.length) o.teammates = mates;
      const t = myTeam(); if (t && t.coach && t.coach.look) o.coach = { look: t.coach.look };
    } catch (e) { console.warn('locker opts', e); }
    return o;
  }
  // ---- what the stage shows: [kind, key, opts()]. The key says when the room has to be built again.
  function hubStage() {
    const P = state.player || {}, t = myTeam() || {}, me = JSON.stringify(P.look || {}) + (P.number || 0) + (t.id || ''), kit = (x, n) => kitOf(x, n);
    const PG = page && placesOf()[tab] && placesOf()[tab].pages ? placesOf()[tab].pages[page] : null, k = (PG && PG[2] && PG[2].stage) || (placesOf()[tab] || {}).stage || tab;
    const best = n => (simQ('leagueLeaders', state) || []).filter(e => e && e.player && (e.team || e.player.teamId)).slice(0, n);
    if (k === 'today') {
      if (isCm()) { const e = best(1)[0]; return e ? ['title', e.player.id, () => ({ look: e.player.look, kit: kit(e.team, e.player.number) })] : null; }
      return offOn() ? ['house', ''] : ['locker', me, () => lockerOpts()];
    }
    const base = () => isCm() ? sceneOpts() : lockerOpts();
    if (k === 'player') return ['locker', 'mine' + me + P.name, () => Object.assign(base(), { hub: { k: 'mine', name: P.name } })];
    if (k === 'team' || k === 'gym') {
      const T = isCm() ? (state.league.teams || []).slice().sort((a, b) => (b.rating || 0) - (a.rating || 0))[0] : t; if (!T) return null;
      const L = rosterOf(T.id).filter(p => p && !p.isMe).slice(0, isCm() ? 6 : 5), man = p => ({ look: p.look, kit: kit(T, p.number) });
      return ['arena', 'gym' + (isCm() ? '' : me) + T.id + L.map(p => p.id), () => Object.assign(base(), { kit: kit(T, P.number), practice: {}, hub: { k: 'gym', people: (isCm() ? [] : [{ look: P.look, kit: kit(T, P.number) }]).concat(T.coach && T.coach.look ? [{ coach: 1, look: T.coach.look }] : [], L.map(man)) } })];
    }
    if (k === 'league') { const L = best(3); return ['arena', 'league' + (t.id || '') + L.map(e => e.player.id), () => Object.assign(base(), { hub: { k: 'league', people: L.map(e => ({ look: e.player.look, kit: kit(e.team || teamById(e.player.teamId), e.player.number) })) } })]; }
    if (k === 'city') {
      const D = window.HR.Designer; let st = null; try { st = D && D.street ? D.street(P.look) : null; } catch (e) { st = null; }
      const look = st || Object.assign({}, P.look, { casual: true });
      return ['city', 'city' + (t.id || '') + JSON.stringify(look), () => Object.assign(base(), { look, hub: { k: 'city', shops: cityList().map(s => ({ img: cityPic(s.k), name: s.name, c: s.c })) } })];
    }
    if (k === 'park') { const look = Object.assign({}, P.look, { casual: true }); return ['arena', 'park' + me, () => Object.assign(base(), { street: { seed: 7 }, hub: { k: 'park', people: [{ look }] } })]; }
    if (k === 'office') return ['office', 'office' + (t.id || ''), () => Object.assign(base(), { hub: { k: 'office' } })];
    if (k === 'tv') return ['studio', ''];
    return null;
  }
  // the stage follows the place: the house and the studio have canvases of their own, everything else is HR.Scene. A page
  // covers the room, so the room holds still behind it.
  let hubKey = null, hubOn = null, hubWait = 0;   // what is on the stage; which of the three is showing; the walk that is still coming
  function hubScene(later) {
    clearTimeout(hubWait);
    if (!document.body.classList.contains('mode-hub') || !$('#hub-body', ui)) { hubLeave(); return; }
    let W = null; try { W = hubStage(); } catch (e) { console.warn('hub stage', e); }
    if (!W) return;
    const key = W[0] + '|' + W[1], host = $('#stage'), Ar = window.HR && window.HR.Arrival, Su = window.HR && window.HR.Studio;
    if (later && key !== hubKey) { host.classList.add('away'); hubWait = setTimeout(() => hubScene(), 40); return; }
    const own = W[0] === 'house' || W[0] === 'studio';
    if (W[0] === 'house') {
      let ok = false;   // asked every time: the house itself knows when it has to be built again
      try { const Lo = window.HR.Love, h = Lo && Lo.house ? Lo.house(state) : null; ok = !!(Ar && Ar.homeIdle && Ar.homeIdle(state, { host, her: h ? { look: h.look } : null, kids: h ? h.kids : 0 })); } catch (e) { console.warn('house', e); ok = false; }
      if (!ok) { W = ['locker', 'nohouse', () => lockerOpts()]; if (Ar && Ar.homeIdleHide) Ar.homeIdleHide(); }
    } else if (Ar && Ar.homeIdleHide) Ar.homeIdleHide();
    if (W[0] === 'studio') { if (Su && (hubOn !== 'studio' || !$('.dy-cv', host))) { try { Su.mount(host, { still: true }); } catch (e) { console.warn('studio', e); } } }
    else if (hubOn === 'studio' && Su) { try { Su.unmount(); } catch (e) { /* gone already */ } }
    hubOn = W[0] === 'house' || W[0] === 'studio' ? W[0] : 'scene';
    if (hubOn === 'scene' && key !== hubKey) { scene('sleep', false); scene('setScene', W[0], W[2]()); scene('setPose', W[0] === 'title' ? 'dribble' : 'idle'); }
    hubKey = own && hubOn === 'scene' ? null : key;
    host.classList.toggle('own', hubOn !== 'scene' || tab === 'today');   // these were framed for a wide window, so they get one: the open part of the screen
    host.classList.remove('away');
    hubFit();
    scene('sleep', hubOn !== 'scene' || hubLv() === 'page');
  }
  function hubLeave() {
    clearTimeout(hubWait); if (hubOn == null) return;
    const Ar = window.HR && window.HR.Arrival; if (Ar && Ar.homeIdleHide) Ar.homeIdleHide();
    if (hubOn === 'studio') { try { window.HR.Studio.unmount(); } catch (e) { /* the show took it over */ } }
    const host = $('#stage'); if (host) host.classList.remove('own', 'away');
    hubOn = null; hubKey = null; scene('setLift', 0); scene('sleep', false);
  }
  // the room has to stay in sight: things get smaller (data-fit 0 to 3) until enough of it shows. The picture is lifted so its
  // middle is in the middle of what is left open. A stop that is only being swiped in (`peek`) leaves the room alone.
  function hubFit(peek) {
    const body = peek || $('#hub-body', ui), box = body && body.firstElementChild; if (!box) return;
    const tb = $('#topbar', ui), top = tb ? tb.offsetHeight : 0, lv = body.dataset.lv, win = $('.lcd-win', box);
    if (top) document.body.style.setProperty('--hub-top', top + 'px');
    if (lv === 'page') return;
    const cs = getComputedStyle(body), room = body.clientHeight - parseFloat(cs.paddingBottom) - parseFloat(cs.paddingTop), want = clamp(room * (win ? 0.42 : lv === 'home' ? 0.34 : 0.4), 90, 420), left = () => win ? win.offsetHeight : room - box.offsetHeight;
    let n = 0; for (; n < 4; n++) { body.dataset.fit = n; if (left() >= want) break; }
    body.classList.toggle('snug', left() < 60);
    // a long name on a small phone gets smaller letters, never a cut
    $$('.tile .t-tx b, .tile .t-tx small, .cy-money b', box).forEach(e => { e.style.fontSize = ''; if (!e.offsetWidth) return; let f = parseFloat(getComputedStyle(e).fontSize); while (e.scrollWidth > e.clientWidth && f > 9) e.style.fontSize = --f + 'px'; });
    if (peek) return;
    const open = Math.max(0, left()), H = app.clientHeight || 1;
    document.body.style.setProperty('--hub-open', Math.round(top + open + 10) + 'px');
    scene('setLift', tab === 'today' ? (isCm() ? -0.06 : 0) : clamp((win ? 0.52 : 0.5) - (top + open / 2) / H, 0, 0.4));
  }

  // Persist a cursor, never an animation clock. A reload can repeat a reveal but
  // cannot issue a second set of awards or simulate a second postseason.
  function pendingShow() {
    const b = state && state.broadcast;
    return b && b.season === state.season && !b.done;
  }
  function endSeason() {
    if (dynBusy || cmRun || !Sim().seasonReady(state)) return;
    if (!Sim().endRegularSeason(state, true)) return;
    if (G && G.ended) leaveGate(); else playAwards();
  }
  // the show has been seen and your team is out: what is left is the play-in bracket (v159: shows saved before said it with step 8)
  const awDone = b => !!b.missed || (b.step === 8 && b.ids.length < 8);
  function playAwards() {
    if (!pendingShow() || document.getElementById('hr-awards')) return;
    const b = state.broadcast;
    const persist = () => { if (!Sim().save(state)) toast('Storage full. Awards may not stay saved.', 'bad'); };
    const finish = () => {
      if (!Sim().releasePlayoffs(state)) return;
      persist();
      if (isCm()) { setPlace('league:playoffs'); renderCm(true); }
      else goHub('league:playoffs');
    };
    function missedBracket() {
      // A career outside the top ten can inspect the play-in bracket before the
      // normal CPU postseason runs. Do not show next year's office early.
      setMode('hub');
      show(`<div class="hub-body"><div class="tabpage"><p class="dim">${esc(myTeam().name)} finished outside the play-in.</p>
        ${bracketHTML(Sim().playoffView(state))}</div></div>
        <button class="btn gold wide" data-act="watchFinish">SIM PLAYOFFS</button>`, 'hub aw-missed');
    }
    if (awDone(b)) return missedBracket();
    scene('sleep', true);
    window.HR.Awards.play({ b, teamById, kitOf, esc, logo, pfImg, ico, Snd, year: yr(state.season), persist,
      complete() {
        scene('sleep', false);
        if (!isCm() && !state.playoff.alive) { b.missed = 1; persist(); missedBracket(); }
        else finish();
      }
    });
  }
  function goHub(t) {
    if (pendingShow()) { playAwards(); return; }
    if (isCm()) { renderCm(true); return; }   // v66: the commissioner league has its own screens
    G = null; if (t) setPlace(t);
    if (sim('seasonOver', state)) { goOffseason(); return; }
    setMode('hub');
    dynPrep();
    twSync();
    hubKey = null; hubShow('');
    renderTop(); renderTab();
    if (!arrivalCheck() && !rulesAsk() && offOn()) { try { HR.OffDay.agentAuto(); } catch (e) { console.warn('offday', e); } }
  }
  function hubShow(cls) {
    const scr = show('<div class="topbar" id="topbar"></div><div class="hub-body" id="hub-body"></div><nav class="dock" id="dock" aria-label="Menu"></nav>', 'hub ' + cls);
    try { const mt = myTeam(); if (!isCm() && mt && mt.primary) scr.style.setProperty('--tc', mt.primary); } catch (e) {}   // the menus glow in your team's colour
    return scr;
  }
  // v46 (Shine): off days. HR.Days runs the calendar (a game every other day), HR.OffDay draws the day, HR.Love is Findr.
  // On an off day home is your house (HR.Arrival.homeIdle) instead of the locker room: hubStage above.
  const ODm = () => (window.HR && window.HR.OffDay) || null;
  const Tr = () => (window.HR && window.HR.Tour) || null;   // v78 the new player's tutorial
  function offOn() { try { const D = window.HR.Days; return !!(state && state.player && D && ODm() && D.isOff(state)); } catch (e) { return false; } }

  // ------------------------------------------------------------------ v48 (Shine): 1v1 AT THE PARK
  // "1v1ing your teammate will make it a actual 1v1 on a concrete court with a crowd around you guys". A real live game
  // (HR.Match street mode: one a side, check ball up top, 1s and 2s, make it take it, first to 11) on the street court
  // (HR.Scene's street dressing), played with the live game's own controls: the dribble circle, hold-and-release shooting,
  // contest / steal / press on defence. startStreet({ pid, to, done }) -> false when it can't run; done(res) gets
  // { won, us, them, line, quit, first } when it's over and the off day carries on from there.
  function streetCSS() {
    if (document.getElementById('st-css')) return;
    const c = document.createElement('style'); c.id = 'st-css';
    c.textContent = [
      '.sb.street{grid-template-columns:1fr auto 1fr}',
      '.sb.street .sb-side b.sb-nm{font:9px/1.2 var(--hd);color:#fff;max-width:92px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.sb.street .sb-mid{display:flex;flex-direction:column;align-items:center;gap:2px}.sb.street .sb-mid b{font:14px var(--bd);color:#ffd23f}.sb.street .sb-mid span{font:13px var(--bd);color:#c8c4e8;letter-spacing:.5px}',
      '.st-in{position:absolute;left:12px;right:12px;bottom:calc(var(--sab,0px) + 18px);z-index:60;background:rgba(12,10,28,.9);border:3px solid #0a0818;box-shadow:inset 0 0 0 2px #ffd23f,0 8px 0 rgba(0,0,0,.35);padding:16px 14px;display:flex;flex-direction:column;gap:10px;align-items:stretch;text-align:center;animation:stIn .5s steps(6)}',
      '.st-in small{font:14px var(--bd);color:#ffd23f;letter-spacing:1px}.st-in .vs{display:flex;align-items:center;justify-content:center;gap:12px}.st-in .vs div{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:96px}',
      '.st-in .vs img{width:64px;height:64px;image-rendering:pixelated;background:#1a1630;border:2px solid #3a3460}.st-in .vs b{font:10px var(--hd);color:#fff}.st-in .vs i{font:14px var(--bd);color:#9d97c9;font-style:normal}.st-in .vs em{font:16px var(--hd);color:#ff5a4e;font-style:normal}',
      '.st-in p{margin:0;font:600 15px/1.35 var(--bd);color:#e8e4ff}.st-in .rules{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}.st-in .rules span{font:13px var(--bd);color:#14122b;background:#7af0a8;padding:4px 6px}',
      '.st-final{position:absolute;left:12px;right:12px;bottom:calc(var(--sab,0px) + 18px);z-index:60;background:rgba(12,10,28,.92);border:3px solid #0a0818;box-shadow:inset 0 0 0 2px #7af0a8;padding:18px 14px;display:flex;flex-direction:column;gap:10px;text-align:center;animation:stIn .5s steps(6)}',
      '.st-final.l{box-shadow:inset 0 0 0 2px #ff5a4e}.st-final small{font:14px var(--bd);color:#9d97c9}.st-final b{font:20px/1.2 var(--hd);color:#7af0a8}.st-final.l b{color:#ff7a6a}.st-final span{font:26px var(--hd);color:#fff}',
      '.st-final .ln{display:flex;justify-content:center;gap:12px}.st-final .ln div{display:flex;flex-direction:column;gap:3px}.st-final .ln b{font:13px var(--hd);color:#fff}.st-final .ln small{font:13px var(--bd)}',
      'body.st-intro #gpl,body.st-intro .bhc,body.st-intro .sb{opacity:0;pointer-events:none}',
      '@keyframes stIn{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}'
    ].join('\n');
    document.head.appendChild(c);
  }
  function startStreet(o) {
    o = o || {};
    const S_ = window.HR.Scene, M_ = window.HR.Match, P = state && state.player, mt = myTeam();
    const mate = o.mate || (mt && (mt.roster || []).find(x => x.id === o.pid));   // v89: o.mate = a made-up opponent (the P DEF test)
    if (!S_ || !S_.startMatch || !M_ || !P || !mate) return false;
    streetCSS();
    const street = l => (window.HR.Designer && window.HR.Designer.street) ? window.HR.Designer.street(l) : Object.assign({}, l, { casual: true });
    const meLook = street(P.look), D_ = window.HR.Designer, day = state.season + '.' + ((state.days && state.days.n) || 0);
    let hisLook = null; try { hisLook = D_ && D_.outfit ? D_.outfit(mate, { day, not: meLook.casual && meLook.casual.tee }) : null; } catch (e) { console.warn('outfit', e); }   // v170 his own clothes: his money, his game, who he is
    hisLook = hisLook || street(mate.look);
    const first = String(mate.name || 'him').split(' ')[0], last = mate.last || String(mate.name || '').split(' ').slice(-1)[0];
    const meE = { id: 'me', isMe: true, name: P.name, pos: P.position, attrs: P.attrs, look: P.look, number: P.number, traits: P.traits, tendOv: P.tendOv, gene: !!P.gene };
    const my = { abbr: 'YOU', city: '', name: P.name, primary: '#ffd23f', secondary: '#14122b' };
    const opp = { abbr: String(first).toUpperCase().slice(0, 6), city: '', name: mate.name, primary: '#2ec4b6', secondary: '#14122b' };
    const pub = (x, isMe, look) => ({ id: x.id, name: x.name, number: x.number, pos: x.pos, look, isMe: !!isMe });
    const s = { street: true, my, opp, home: true, lu: { us: [meE], them: [mate] }, lineups: { us: [pub(meE, true, meLook)], them: [pub(mate, false, hisLook)] }, myLine: {} };
    const to = o.to || 11, seed = ((state.days && state.days.day) || 1) * 7 + String(o.pid).length * 13 + 5;
    const g = G = { s, street: { to, pid: o.pid, first, last, done: o.done, ovr: Math.round(mate.ovr || 0), only: o.lab ? 0 : undefined }, speed: 1, ended: false, paused: false, feed: [] };
    G.skipP = new Promise(r => { G.skipR = r; });
    setMode('game');
    scene('setCamMode', 'behind');
    scene('onCue', (type, c) => onCourtCue(G, type, c));
    scene('setScene', 'arena', { look: meLook, kit: { primary: '#f4f1ff', secondary: '#14122b', number: P.number }, oppKit: { primary: '#14122b', secondary: '#f4f1ff', number: mate.number }, team: my, opp, lineups: s.lineups, street: { seed } });
    if (!startLive(g)) { G = null; goHub('today'); return false; }
    // the walk-in: the court, the crowd, the two of you squared up at the top of the key, waiting on you
    g.paused = true; scene('pauseMatch', true);
    document.body.classList.add('st-intro');
    let yaw = 2.5, spin = 0;
    scene('cine', { x: 6.5, y: 1.3, z: 0, d: 15, h: 5.2, yaw, k: 6, snap: true });
    const orbit = setInterval(() => { if (G !== g || g.started) { clearInterval(orbit); return; } spin++; yaw -= 0.05; scene('cine', { yaw, d: Math.max(7.5, 15 - spin * 0.16), h: Math.max(2.2, 5.2 - spin * 0.06), k: 1.6 }); }, 100);
    const ov = document.createElement('div'); ov.className = 'st-in';
    const mOvr = Math.round(sim('ovr', P) || 0);
    ov.innerHTML = `<small>1V1 AT THE PARK</small>
      <div class="vs"><div><img src="${portraitURL(meLook, myKit())}" alt=""><b>YOU</b><i>${mOvr} OVR</i></div><em>VS</em><div><img src="${portraitURL(hisLook, kitOf(o.team || mt, mate.number))}" alt=""><b>${esc(String(first).toUpperCase())}</b><i>${o.team ? esc(o.team.abbr) + ' · ' : ''}${o.tag ? esc(o.tag) : g.street.ovr ? g.street.ovr + ' OVR' : esc(mate.pos || '')}</i></div></div>
      <div class="rules"><span>FIRST TO ${to}</span><span>1s AND 2s</span>${o.lab ? '<span>YOUR BALL EVERY TIME</span>' : '<span>MAKE IT, TAKE IT</span><span>MISS, LOSE IT</span>'}<span>CHECK UP TOP</span></div>
      <p>${o.note ? esc(o.note) : esc(first) + ' talked a lot of trash on the way over. Half the neighbourhood followed you here to see if he can back it up.'}</p>
      <button class="btn big gold" data-st="go">CHECK IT UP</button>`;
    app.appendChild(ov);
    Snd.play('cheer'); music('crowd');
    const go = () => {
      if (G !== g || g.started) return; g.started = true; clearInterval(orbit);
      ov.remove(); document.body.classList.remove('st-intro');
      scene('cine', null); g.paused = false; g.lastT = performance.now(); scene('pauseMatch', false);
      Snd.play('whistle');
    };
    ov.querySelector('[data-st="go"]').addEventListener('click', () => { Snd.play('tap'); go(); });
    return true;
  }
  // v89 (Shine: "give me something so I can 1v1 a guy at the park with 99 P DEF and 70 ... like a 1v1 lab"): the
  // 1V1 LAB button on the Today tab. A park game against your own
  // mirror. He has your ratings, your position and your size, so the only thing that changes between the two buttons
  // is his Perimeter Defence. Nothing about it touches the career (no energy, no day, no chemistry).
  function labPick() {
    modal({ title: '1V1 LAB', cls: 'lab-pick', body: 'You against your mirror at the park: your ratings, your position, your size. Pick his Perimeter Defence and go at him. You have the ball every time, first to 11. Or take on the Tank: 6\'8, 95 Strength, and he gets the ball too. Nothing here counts for your career.',
      buttons: [{ label: '99 P DEF', value: 99, cls: 'gold' }, { label: '85 P DEF', value: 85 }, { label: '70 P DEF', value: 70 }, { label: '40 P DEF', value: 40 }, { label: 'VS THE TANK · 95 STR', value: 'tank', cls: 'teal wide' }, { label: 'BACK', value: 0 }] })
      .then(pd => { if (pd && !(pd === 'tank' ? tankTest() : pdTest(pd))) toast('The lab needs the 3D court (WebGL)', 'bad'); });
  }
  // v90.1 (Shine: "add a 95 strength 85 dribble 6'8 dude to the 1v1 lab with a 92 layup and 94 dunk", "let my build just
  // one v one a bot that is the tank"): your own player against him, park rules (make it, take it), so he comes at you too
  const TANK = { id: 'tank', name: 'Tank', last: 'Tank', pos: 'SF', number: 95, body: { heightIn: 80, weightLb: 240, wingspanIn: 85, cmStrength: 95 }, traits: { composure: 60, hustle: 60, compassion: 50 },
    attrs: { layup: 92, dunk: 94, inside: 82, mid: 72, three: 68, ft: 72, dribble: 85, pass: 70, reb: 75, perD: 75, intD: 75, steal: 60, block: 65 } };
  function tankTest() {
    const P = state && state.player, mt = myTeam(); if (!P || !mt) return false;
    const face = (mt.roster || []).filter(x => x.look && typeof x.look === 'object')[0];
    const mate = Object.assign({}, TANK, { look: Object.assign({}, face ? face.look : P.look, TANK.body) });
    return startStreet({ pid: mate.id, mate, to: 11, tag: '95 STR', note: '6\'8, 95 Strength, 85 Dribble, 92 Layup, 94 Dunk. Your build against his. Nothing here counts for your career.' });
  }
  function pdTest(pd) {
    const P = state && state.player, mt = myTeam(); if (!P || !mt) return false;
    const face = (mt.roster || []).filter(x => x.look && typeof x.look === 'object')[0], body = P.look || {};
    const look = Object.assign({}, face ? face.look : body, { heightIn: body.heightIn, weightLb: body.weightLb, wingspanIn: body.wingspanIn });
    const mate = { id: 'pd' + pd, name: 'Mirror ' + pd, last: 'Mirror', pos: P.position, number: pd, look, attrs: Object.assign({}, P.attrs, { perD: pd }) };
    return startStreet({ pid: mate.id, mate, to: 11, lab: true, tag: pd + ' P DEF', note: 'He is you: your ratings, your position, your size. Only his Perimeter Defence is different, a ' + pd + '. You have the ball every time.' });
  }
  function finishStreet(g, quit) {
    if (!g || g.ended) return;
    g.ended = true; cancelAnimationFrame(g.raf); closeLiveMeter(g); try { shUp(null); } catch (e) { /* no thumb down */ }
    document.body.classList.remove('st-intro');
    const M = g.M, L = (M && M.me && M.me.line) || {}, won = !quit && M.score[0] > M.score[1];
    const res = { won, us: M.score[0], them: M.score[1], line: Object.assign({}, L), quit: !!quit, first: g.street.first, to: g.street.to };
    const out = () => {
      // the last frame (you or him celebrating, the crowd up) goes back with the result, for the card afterwards
      try { const c = window.HR.Scene.grab && window.HR.Scene.grab(); if (c) res.pic = c.toDataURL('image/jpeg', 0.85); } catch (e) { /* no picture */ }
      $$('.catch, .qbanner, .bigtxt, .st-final, .st-in', app).forEach(e => e.remove());
      scene('stopMatch'); scene('cine', null); if (G === g) G = null;
      goHub('today');
      try { if (g.street.done) g.street.done(res); } catch (e) { console.warn('street done', e); }
    };
    if (quit) { out(); return; }
    const pct = (m, a) => a ? Math.round(100 * m / a) + '%' : '-';
    const ov = document.createElement('div'); ov.className = 'st-final ' + (won ? 'w' : 'l');
    ov.innerHTML = `<small>FINAL · FIRST TO ${g.street.to}</small><b>${won ? 'YOU WIN' : esc(String(g.street.first).toUpperCase()) + ' WINS'}</b><span>${M.score[0]} - ${M.score[1]}</span>
      <div class="ln"><div><b>${L.pts || 0}</b><small>PTS</small></div><div><b>${(L.fgm || 0)}/${(L.fga || 0)}</b><small>FG ${pct(L.fgm || 0, L.fga || 0)}</small></div><div><b>${L.stl || 0}</b><small>STL</small></div><div><b>${L.blk || 0}</b><small>BLK</small></div></div>
      <button class="btn big gold">CONTINUE</button>`;
    app.appendChild(ov);
    ov.querySelector('button').addEventListener('click', () => { Snd.play('tap'); out(); });
  }
  // ------------------------------------------------------------------ v77 PRACTICE (Shine)
  // "practice where it brings you to a regular 3d practice court in a practice jersey": HR.Practice says what and with whom,
  // HR.Match's practice mode runs the reps, HR.Scene dresses the gym; this is the way in, the board on top, and the grade.
  // startPractice({ id, fixed }): fixed = it's what went wrong last game (it counts for a bit more).
  function pracCSS() {
    if (document.getElementById('pc-css')) return;
    const c = document.createElement('style'); c.id = 'pc-css';
    c.textContent = [
      '.sb.prac{display:flex;align-items:center;gap:10px;grid-template-columns:none;padding-left:12px;padding-right:12px}',
      '.sb.prac .pc-n{min-width:0;flex:1 1 auto}.sb.prac .pc-n b{display:block;font:10px/1.3 var(--hd);color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sb.prac .pc-d{flex:none;flex-wrap:nowrap}.sb.prac .pc-d.m{gap:3px}.sb.prac .pc-d.m i{width:10px;height:10px;border-width:1px}.sb.prac .pc-n span{display:block;font:13px/1.3 var(--bd);color:#ffd23f;margin-top:3px}',
      '.pc-d{margin-left:auto;display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;max-width:150px}.pc-d i{width:13px;height:13px;background:#0a0818;border:2px solid #4a4578}.pc-d i.now{border-color:#ffd23f}.pc-d i.a{background:#3ddc5a;border-color:#3ddc5a}.pc-d i.b{background:#ffd23f;border-color:#ffd23f}.pc-d i.c{background:#ff5a4e;border-color:#ff5a4e}',
      '.pc-say{position:absolute;left:12px;right:12px;top:calc(var(--sat,0px) + 88px);z-index:40;display:grid;grid-template-columns:44px 1fr;gap:9px;align-items:center;background:rgba(12,10,28,.88);border:2px solid #0a0818;box-shadow:inset 0 0 0 2px #4a4578;padding:7px 10px 7px 7px;opacity:0;transform:translateY(-8px);transition:opacity .15s,transform .15s;pointer-events:none}.pc-say.on{opacity:1;transform:none}',
      '.pc-say img{width:44px;height:44px;image-rendering:pixelated;background:#1a1630}.pc-say b{display:block;font:9px/1.3 var(--hd);color:#ffd23f}.pc-say.a b{color:#3ddc5a}.pc-say.c b{color:#ff7a6a}.pc-say span{display:block;font:600 16px/1.2 var(--bd);color:#fff;margin-top:2px}',
      '.pc-in p.k{font:600 15px/1.3 var(--bd);color:#7af0a8}.pc-in p.pc-note{font:600 14px/1.35 var(--bd);color:#cfc8ee}.pc-in .co{display:grid;grid-template-columns:72px 1fr;gap:12px;align-items:center;text-align:left}.pc-in .co img{width:72px;height:72px;image-rendering:pixelated;background:#1a1630;border:2px solid #3a3460}.pc-in .co b{display:block;font:14px/1.25 var(--hd);color:#fff;margin:5px 0}.pc-in .co i{font:600 14px/1.25 var(--bd);color:#c8c4e8;font-style:normal}',
      '.st-final.pc b.g{font:54px/1 var(--hd);color:#ffd23f}.st-final.pc .pc-d{margin:0 auto;justify-content:center;max-width:none}.st-final.pc p{margin:0;font:600 16px/1.35 var(--bd);color:#e8e4ff}.st-final.pc .up{font:11px/1.4 var(--hd);color:#3ddc5a}',
      'body.st-intro .pc-say{display:none}'
    ].join('\n');
    document.head.appendChild(c);
  }
  // practice gear: a light jersey with your number in the team's colour, the team's shorts (a team with light colours practises in the dark one)
  function pracKit() {
    const t = myTeam() || {}, lum_ = h => { const n = parseInt(String(h || '#000').replace('#', ''), 16) || 0; return 0.3 * (n >> 16 & 255) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255); };
    const c = lum_(t.primary) < 165 ? t.primary : lum_(t.secondary) < 165 ? t.secondary : '#23232e';
    return { primary: '#d9dae2', secondary: c, number: state.player.number, bot: c };
  }
  function startPractice(o) {
    const S_ = window.HR.Scene, M_ = window.HR.Match, PR = window.HR.Practice, P = state && state.player, mt = myTeam();
    const w = PR && P && PR.setup(state, o.id);
    if (!w || !S_ || !S_.startMatch || !M_) return false;
    if (P.energy < 20) { toast('Too tired to practice. Get some sleep.', 'bad'); return true; }
    streetCSS(); pracCSS();
    const co = w.coach, d = w.drill, meE = { id: 'me', isMe: true, name: P.name, pos: P.position, attrs: P.attrs, look: P.look, number: P.number, traits: P.traits, tendOv: P.tendOv, gene: !!P.gene };
    const kit = pracKit(), my = Object.assign({}, mt), opp = { abbr: 'COACH', city: '', name: co.name, primary: '#17161d', secondary: '#d8d4e8' };
    const s = { street: true, my, opp, home: true, lu: { us: [meE], them: [co] }, lineups: { us: [{ id: 'me', name: P.name, number: P.number, pos: P.position, look: P.look, isMe: true }], them: [{ id: co.id, name: co.name, number: '', pos: co.pos, look: co.look }] }, myLine: {} };
    const g = G = { s, prac: { id: o.id, fixed: !!o.fixed, d, co, res: [], dbg: o.dbg }, street: { to: 9999, prac: w.prac, first: co.first, last: co.last }, speed: 1, ended: false, paused: false, feed: [] };
    g.prac.face = portraitURL(co.look, opp);
    G.skipP = new Promise(r => { G.skipR = r; });
    setMode('game'); music(null);
    scene('setCamMode', 'behind');
    scene('onCue', (type, c) => onCourtCue(G, type, c));
    scene('setScene', 'arena', { look: P.look, kit, oppKit: { primary: '#17161d', secondary: '#d8d4e8', number: '' }, team: my, opp, lineups: s.lineups, practice: { stick: w.prac.mode === 'stick' } });
    if (!startLive(g)) { G = null; goHub('today'); return false; }
    g.paused = true; scene('pauseMatch', true);
    document.body.classList.add('st-intro');
    let yaw = 2.2; scene('cine', { x: 6.8, y: 1.6, z: 0, d: 13, h: 3.4, yaw, k: 6, snap: true });
    const orbit = setInterval(() => { if (G !== g || g.started) { clearInterval(orbit); return; } yaw -= 0.018; scene('cine', { yaw, d: 10.5, h: 2.6, k: 1.2 }); }, 100);
    const ov = document.createElement('div'); ov.className = 'st-in pc-in';
    ov.innerHTML = `<div class="co"><img src="${g.prac.face}" alt=""><div><small>${o.fixed ? 'FROM LAST GAME' : 'TODAY\'S WORK'}</small><b>${esc(d.name.toUpperCase())}</b><i>${esc(d.sub)}, ${d.n} ${d.mode === 'spot' ? 'shots' : 'reps'}</i></div></div>
      <p>${esc(d.how)}</p><p class="k">${esc(d.key)}</p>${d.note ? `<p class="pc-note">${esc(d.note)}</p>` : ''}
      <button class="btn big gold" data-st="go">LET'S WORK</button><button class="btn" data-st="no">NOT TODAY</button>`;
    app.appendChild(ov);
    const go = () => {
      if (G !== g || g.started) return; g.started = true; clearInterval(orbit);
      ov.remove(); document.body.classList.remove('st-intro');
      scene('cine', null); g.paused = false; g.lastT = performance.now(); scene('pauseMatch', false); Snd.play('whistle');
    };
    ov.querySelector('[data-st="go"]').addEventListener('click', () => { Snd.play('tap'); go(); });
    ov.querySelector('[data-st="no"]').addEventListener('click', () => { Snd.play('tap'); g.started = true; clearInterval(orbit); ov.remove(); leavePractice(g); });
    return true;
  }
  const pcCls = q => q >= 0.75 ? 'a' : q >= 0.4 ? 'b' : 'c';
  const pcDots = (res, n, now) => Array.from({ length: n }, (_, i) => `<i class="${i < res.length ? pcCls(res[i].g) : i === res.length && now ? 'now' : ''}"></i>`).join('');
  function renderPractice(g) {
    const d = g.prac.d, spot = d.mode === 'spot';
    show(`<div class="sb live street mc prac"><div class="pc-n"><b>${esc(d.name.toUpperCase())}</b><span id="pc-c">${spot ? 'SHOT' : 'REP'} 1 OF ${d.n}</span></div><div class="pc-d ${d.n > 7 ? 'm' : ''}" id="pc-d">${pcDots([], d.n, true)}</div><div class="shotclk off" id="shotclk"></div></div>
      <button class="mc-pz" data-act="pause" aria-label="Pause"><i></i><i></i></button>
      <div class="pc-say" id="pc-say"><img src="${g.prac.face}" alt=""><div><b></b><span></span></div></div>
      <div class="bhc" id="bhc" style="display:none"></div><div class="pflash" id="pflash"></div><div class="cue" id="cue"></div><div class="smeter" id="smeter"></div>
      <div class="mc-feed" id="feed"></div><div class="mc-gd" id="mc-gd"></div>
      <div class="gpanel live mc handling" id="gpl"><div class="dz" id="dz">
        <div class="dz-l"><div class="dz-mv" id="dz-mv"></div>
          <div class="dcirc stick" id="dcirc"><canvas id="dz-tr" width="200" height="200"></canvas><i class="dc-mid"></i><i class="dc-knob" id="dc-knob"></i><b class="dc-a u">${spot ? 'MOVE' : 'DRIVE'}</b><b class="dc-a l"></b><b class="dc-a r"></b><b class="dc-a d"></b></div>
          <div class="dz-tip" id="dz-tip"></div></div>
        <div class="dz-r mc-r" id="dz-r"></div></div></div>
      <div class="sheet" id="sheet"></div>`, 'game mcg');
    g.dzMode = 'stick'; g.dzKey = null; g.tgL = '';
  }
  function pcSay(g, head, line, cls, ms) {
    const el = $('#pc-say', ui); if (!el) return;
    el.querySelector('b').textContent = head; el.querySelector('span').textContent = line || ''; el.className = 'pc-say on ' + (cls || '');
    clearTimeout(g.sayT); g.sayT = setTimeout(() => { if (el.isConnected) el.classList.remove('on'); }, ms || 1900);
  }
  function pracEvent(g, t, o) {   // true: nothing else to call out
    const W = g.prac, d = W.d;
    if (t === 'end') { finishPractice(g); return true; }
    if (t === 'repstart') {
      const c = $('#pc-c', ui), dd = $('#pc-d', ui); if (c) c.textContent = (d.mode === 'spot' ? 'SHOT ' : 'REP ') + o.i + ' OF ' + o.n; if (dd) dd.innerHTML = pcDots(W.res, d.n, true);
      if (o.i === 1 && !W.said) { W.said = 1; pcSay(g, String(W.co.first).toUpperCase(), d.how, '', 3400); } else if (d.mode !== 'spot') Snd.play('tap');
      return true;
    }
    if (t === 'rep') {
      if (o.g != null) W.res.push({ g: o.g, t: o.t });
      const dd = $('#pc-d', ui); if (dd) dd.innerHTML = pcDots(W.res, d.n, false);
      const cls = o.g == null ? '' : pcCls(o.g);
      if (d.mode !== 'spot' || o.note) pcSay(g, o.t, o.note, cls, d.mode === 'spot' ? 1100 : 1900);
      Snd.play(o.g == null ? 'whistle' : o.g >= 0.75 ? 'perfect' : o.g >= 0.4 ? 'coin' : 'tap');
      return true;
    }
    if (t === 'pcend') { Snd.play('whistle'); return true; }
    if (t === 'score') { Snd.play(o.team === 0 ? 'swish' : 'tap'); if (o.me && o.kind === 'dunk') bigText('SLAM!', 'gold result', 900); return true; }
    if (t === 'miss' || t === 'ftmiss') { Snd.play('tap'); return true; }
    if (/^(check|stop|buzzer|foul|violation|rebound|feed|jump|call|iso|release|focus|tg|fire|out)$/.test(t)) return true;
    return !!mcEvent(g, t, o) || t === 'move' || t === 'steal' || t === 'block' || t === 'beat';
  }
  function pracPause(g) {
    if (g.paused) return;
    g.paused = true; scene('pauseMatch', true); shUp(null); closeLiveMeter(g); if (g.dp && g.dp.down) dzUp(null);
    const n = g.prac.res.length;
    modal({ title: 'PAUSED', body: n ? `You're ${n} of ${g.prac.d.n} in. Leave now and the rest don't count.` : 'You haven\'t started. Leave and you can still work today.', cancel: false,
      buttons: [{ label: 'RESUME', value: false, cls: 'teal' }, { label: n ? 'END PRACTICE' : 'LEAVE', value: true, cls: 'coral' }] })
      .then(quit => { if (G !== g || g.ended) return; if (!quit) { g.paused = false; g.lastT = performance.now(); scene('pauseMatch', false); return; } if (n) finishPractice(g); else leavePractice(g); });
  }
  function leavePractice(g, then) {
    g.ended = true; cancelAnimationFrame(g.raf); closeLiveMeter(g); clearTimeout(g.sayT); document.body.classList.remove('st-intro');
    $$('.catch, .qbanner, .bigtxt, .st-final, .st-in', app).forEach(e => e.remove());
    scene('stopMatch'); scene('cine', null); if (G === g) G = null;
    goHub('today'); if (then) then();
  }
  function finishPractice(g) {
    if (!g || g.ended) return;
    g.ended = true; cancelAnimationFrame(g.raf); closeLiveMeter(g); clearTimeout(g.sayT); try { shUp(null); } catch (e) { /* no thumb down */ }
    const W = g.prac, d = W.d, PR = window.HR.Practice, q = W.res.reduce((a, r) => a + r.g, 0) / d.n, good = W.res.filter(r => r.g >= 0.75).length;
    let r = null; try { r = PR.finish(state, W.id, q, W.fixed, trainRun); } catch (e) { console.warn('practice', e); }
    if (r && r.ok) { window.HR.Days.ensure(state).work = { t: d.name, s: `${good} good ${d.mode === 'spot' ? 'shots' : 'reps'} out of ${d.n}.${r.statUp ? ' ' + d.label + ' went up.' : ''}`, g: r.grade }; save(); }
    const say = q >= 0.78 ? 'That\'s how you do it. Bring that tomorrow.' : q >= 0.54 ? 'Good work. It\'s coming.' : q >= 0.3 ? 'We\'ll get there. Again next time.' : 'Long day. Sleep on it.';
    const chips = window.HR.OffDay && r && r.fx ? window.HR.OffDay.chipsHTML([{ k: 'xp', v: 1, t: '+' + (r.xp || 0) + ' XP' }].concat(r.fx || [])) : '';
    const ov = document.createElement('div'); ov.className = 'st-final pc';
    ov.innerHTML = `<small>${esc(d.name.toUpperCase())}</small><b class="g">${esc(PR.grade(q))}</b><div class="pc-d">${pcDots(W.res, d.n, false)}</div><p>"${esc(say)}"</p>
      ${r && r.statUp && r.attr ? `<div class="up">${esc(d.label.toUpperCase())} ${r.value - 1} ▸ ${r.value}</div>` : ''}${chips}
      <button class="btn big gold">HIT THE SHOWERS</button>`;
    app.appendChild(ov); Snd.play(q >= 0.54 ? 'cheer' : 'coin'); if (r && r.statUp) flash('#3ddc5a');
    ov.querySelector('button').addEventListener('click', () => { Snd.play('tap'); leavePractice(g); });
  }
  function startAttend(idx, withHer) {
    const D = window.HR.Days, sl = state.slate && state.slate.games && state.slate.games[idx];
    if (!sl || sl[3]) { toast('That game is over.', 'bad'); return; }
    if (!D.useSlot(state, 'night')) { toast('Your evening is already booked.', 'bad'); return; }
    const homeId = sl[2] ? sl[0] : sl[1], awayId = sl[2] ? sl[1] : sl[0];
    let her = null;
    if (withHer && window.HR.Love) { try { window.HR.Love.courtsideDate(state, withHer === true ? null : withHer); const h = typeof withHer === 'string' ? window.HR.Love.view(state, withHer) : window.HR.Love.rel(state); if (h) her = { look: window.HR.Love.body(state, h.id), name: h.first }; } catch (e) { console.warn('love', e); } }
    save();
    let s = null;
    try { s = sim('exhibition', state, homeId, awayId, true); } catch (e) { console.warn(e); }
    const home = teamById(homeId), away = teamById(awayId);
    if (!s) { D.attendDone(state, idx, 0, 0, true); save(); toast('You watched ' + (away ? away.abbr : '') + ' at ' + (home ? home.abbr : '') + ' from courtside.', 'good'); refreshHub(); return; }
    G = { s, exh: true, attend: { idx, her: !!her }, speed: 1, ended: false, paused: false, feed: [] };
    G.skipP = new Promise(r => { G.skipR = r; });
    setMode('game');
    const look = (window.HR.Designer && window.HR.Designer.street) ? window.HR.Designer.street(state.player.look) : Object.assign({}, state.player.look, { casual: true });
    scene('setCamMode', camMode());
    scene('onCue', (type, c) => onCourtCue(G, type, c));
    scene('setScene', 'arena', { look, kit: kitOf(s.my, 0), oppKit: kitOf(s.opp, 0), team: s.my, opp: s.opp, lineups: s.lineups });
    const spot = scene('courtside', { look, her });
    const g = G, tip = (D.gamesToday(state).filter(x => x.idx === idx)[0] || {}).tip || '';
    const go = () => {
      if (G !== g || g.started) return; g.started = true;
      $$('.cs-in,.cs-skip', app).forEach(x => x.remove());
      scene('cine', null);
      if (!startLive(g)) { G = null; D.attendDone(state, idx, 0, 0, true); save(); goHub('today'); return; }
      Snd.play('whistle');
    };
    if (spot) {
      show('', 'game cs-scr');
      scene('cine', { x: spot.x, y: spot.y, z: spot.z, d: 8.5, h: 0.7, yaw: -0.62, k: 6, snap: true });   // v47 wide first: the benches, the rows, then you
      setTimeout(() => { if (G === g && !g.started) scene('cine', { d: 2.9, yaw: 0.18, h: 0.14, k: 0.75 }); }, 900);
      const ov = document.createElement('div'); ov.className = 'cs-in';
      ov.innerHTML = `<small>COURTSIDE${her ? ' · WITH ' + esc(her.name.toUpperCase()) : ''}</small><b>${esc(away ? away.abbr : '')} @ ${esc(home ? home.abbr : '')}</b><span>${esc(away ? away.city + ' ' + away.name : '')} at ${esc(home ? home.city + ' ' + home.name : '')}${tip ? ' · ' + esc(tip) : ''}</span>`;
      app.appendChild(ov);
      const sk = document.createElement('button'); sk.className = 'btn sm cs-skip'; sk.textContent = 'TIP OFF ›'; sk.addEventListener('click', () => { Snd.play('tap'); go(); }); app.appendChild(sk);
      Snd.play('cheer'); music(null);
      setTimeout(go, dbgFast ? 0 : 5200);
    } else go();
  }
  function attendFinish(g, early) {
    const D = window.HR.Days; if (!g || !g.attend || g.attend.done) return null;
    g.attend.done = 1;
    let r = null;
    try { r = early ? D.attendDone(state, g.attend.idx, 0, 0, true) : D.attendDone(state, g.attend.idx, g.M.score[0], g.M.score[1], false, g.simBox && g.simBox.box); } catch (e) { console.warn('attend', e); }
    save(); twSync();
    return r;
  }
  // v33 (Shine): "WELCOME TO [CITY]!", the cinematic of the team you just joined (arrival.js). state.arrival.tid is the
  // team you were last welcomed to; when your team is a different one (a signing, a trade, a new career), it plays once.
  // Saves from before v33 count as already welcomed to the team they are on, so loading a save never plays it.
  let arrBusy = false;
  // v80: make a team's city ahead of its welcome (HR.Arrival.prepare). Only the team is needed, not a career. A city
  // prepared for a team you do not end up on is dropped by the next welcome, and by going back to the title screen.
  function arrivalWarm(team) {
    const A = window.HR && window.HR.Arrival;
    if (!A || !A.prepare || !A.cityView || !team || !team.id) return;
    try { const v = A.cityView(team); if (v) A.prepare(v, { app }); } catch (e) { console.warn('arrival prepare', e); }
  }
  function arrivalWarmDrop() { const A = window.HR && window.HR.Arrival; try { if (A && A.prepareDrop) A.prepareDrop(); } catch (e) {} }
  function arrivalDue() {
    if (!state || !state.player || !state.player.teamId) return false;
    if (!state.arrival) { state.arrival = { tid: state.player.teamId }; save(); return false; }
    return state.arrival.tid !== state.player.teamId;
  }
  // how you got here: a trade (the front office's notice, or this season's trade log), the draft, or a signing
  function arrivalHow(tid, prev) {
    const F = state.fo || {}, notes = [].concat((offCache && offCache.notes) || [], F.notice || []);
    const n = notes.filter(x => x && x.kind === 'traded' && x.to === tid).pop();
    if (n) return { how: 'traded', from: n.from };
    const t = (F.trades || []).filter(x => x && x.s === state.season && ((x.a === tid && (x.aGot || []).includes('me')) || (x.b === tid && (x.aGave || []).includes('me')))).pop();
    if (t) return { how: 'traded', from: t.a === tid ? t.b : t.a };
    if (prev == null) return { how: state.arrival.how || 'start', from: null };
    return { how: 'signed', from: prev };
  }
  function arrivalCheck() {
    const A = window.HR && window.HR.Arrival;
    if (arrBusy || !A || !arrivalDue()) return false;
    const tid = state.player.teamId, prev = state.arrival.tid, h = arrivalHow(tid, prev);
    state.arrival = { tid, season: state.season }; save();   // marked before it plays: a reload never replays it
    let v = null;
    try { v = A.view(state, { tid, from: h.from, how: h.how }); } catch (e) { console.warn('arrival view', e); }
    if (!v) return false;
    arrBusy = true;
    let r = null;
    let hold = null;   // v78 a rookie's first welcome goes into the GM's office and he talks (tour.js)
    try { hold = Tr() && !prev ? Tr().gmHold(state) : null; } catch (e) { hold = null; }
    try { r = A.run(v, { app, Snd, music, hold }); } catch (e) { console.warn('arrival', e); arrBusy = false; return false; }
    r.promise.then(() => { arrBusy = false; rulesAsk(); if (!document.body.classList.contains('mode-game')) music('menu'); });
    return true;
  }
  function energyBar(e) {
    const n = Math.round(clamp(e, 0, 100) / 10), cls = e > 50 ? 'hi' : e >= 25 ? 'mid' : 'lo';
    return `<span class="ebar ${cls}">${Array.from({ length: 10 }, (_, i) => `<i class="${i < n ? 'f' : ''}"></i>`).join('')}</span>`;
  }
  // the top of the screen: who you are, your energy, your money, your phone, and the strip that says where you are
  const cashChip = () => `<button class="chip coin cash" data-act="place" data-arg="city" aria-label="Money">${ico('cash')}<b id="tb-coins">${esc(usdS(myCash()))}</b></button>`;
  function renderTop(oldCoins) {
    if (isCm()) { cmTop(); return; }
    const p = state.player, el = $('#topbar', ui), t = myTeam() || {}; if (!el) return;
    el.innerHTML = `<div class="tb-row">
        <button class="tb-me" data-act="place" data-arg="player" aria-label="Your locker"><img class="pf" src="${portraitURL(p.look, myKit())}" alt="">
        <span class="tb-id"><span class="tb-name">${esc(p.name)}</span><span class="tb-sub"><b>${Math.round(sim('ovr', p) || 0)}</b> OVR · ${esc(t.abbr || '')}</span></span></button>
        <span class="chip en ${p.energy < 25 ? 'low' : ''}" aria-label="Energy">${ico('energy')}<span><b class="en-num">${Math.round(p.energy)}</b>${energyBar(p.energy)}</span></span>
        ${cashChip()}${twBtn('')}
      </div>${laneHTML()}`;
    renderDock();
    if (oldCoins != null && oldCoins !== myCash() && $('#tb-coins', el)) countUp($('#tb-coins', el), myCash(), 600, oldCoins, usdS);
  }
  // one stop, drawn into a page: the one you are on, or the one next door while you swipe
  function fillStop(el, a, cls) {
    const was = [tab, page], [t, k] = a.split(':'); tab = t; page = k || null; const P = placesOf()[t], lv = hubLv(); let html = '';
    try { html = page ? P.pages[page][1]() : P.solo ? P.solo() : `${P.front ? P.front() : ''}${P.tiles ? tilesHTML(P.tiles()) : ''}`; } catch (e) { console.error(e); html = none('Something went wrong here.'); }
    [tab, page] = was; el.dataset.lv = lv; el.dataset.at = a; el.innerHTML = `<div class="tabpage ${cls || ''}">${html}</div>`;
    hubFit(el.id === 'hub-body' ? null : el);
    if (a === 'player:game') archFit(el);
  }
  function renderTab(keepScroll, walk, dir) {
    const PS = placesOf(); if (!PS[tab]) { tab = 'today'; page = null; }
    const P = PS[tab], body = $('#hub-body', ui); if (!body) return;
    if (page && !(P.pages && P.pages[page])) page = null;
    const lv = hubLv(), scr = body.closest('.scr'), sc = body.scrollTop, L = laneAt();
    scr.dataset.lv = lv; scr.dataset.at = tab; document.body.dataset.hub = lv; scr.classList.toggle('more', L.i < L.list.length - 1); scr.classList.toggle('less', L.i > 0);
    fillStop(body, hubAt(), keepScroll || !dir ? 'still' : dir > 0 ? 'in-r' : 'in-l');
    body.scrollTop = keepScroll ? sc : 0;
    runCounts(body);
    hubScene(walk);
  }
  function refreshHub(oldCoins) { renderTop(oldCoins); renderTab(true); arrivalCheck(); }

  // ---- tiles. { to: 'team' | 'player:stats', or act + arg; c: colour; art: an icon's name or html; name, sub (a live number), em (a big number), n (a badge), off }
  function tileHTML(t) {
    const [act, arg] = t.act ? [t.act, t.arg || ''] : [t.to.includes(':') ? 'pg' : 'place', t.to], art = !t.art ? '' : t.art[0] === '<' ? t.art : ico(t.art);
    return `<button class="tile ${t.pic ? 'pic' : ''} ${t.off ? 'off' : ''} ${t.n ? 'has-n' : ''}" style="--c:${t.c || placesOf()[tab].c || '#7a5cff'}" data-act="${act}" data-arg="${esc(arg)}" ${t.to ? `id="tab-${t.to.replace(':', '-')}"` : ''}>
      ${art ? `<span class="t-art">${art}</span>` : ''}<span class="t-tx">${t.em != null ? `<em>${t.em}</em>` : ''}<b>${t.name}</b>${t.sub ? `<small>${t.sub}</small>` : ''}</span>${t.n ? `<i class="t-n">${t.n}</i>` : ''}</button>`;
  }
  // two in a row (three on a short screen when there are many: hub.css). An odd one at the end takes the whole row
  const tilesHTML = list => { list = list.filter(Boolean); return `<div class="tiles ${list.length < 5 ? 'few' : 'many'} ${list.length % 2 ? 'odd' : ''}">${list.map(tileHTML).join('')}</div>`; };

  // v64: the line under a playoff game's tag
  function seriesLine(X, my, opp) {
    if (X.need === 1) return X.pi === '78' ? 'Play-in: win and you are the 7 seed. Lose and you get one more chance.' : X.pi === '910' ? 'Play-in: win to stay alive. Lose and the season is over.' : 'Play-in: win and you are the 8 seed. Lose and the season is over.';
    const s = X.us === X.them ? (X.us ? `Series tied ${X.us}-${X.them}` : `Best of 7 · (${X.seed}) vs (${X.oppSeed})`) : `${X.us > X.them ? my.name : opp.name} lead ${Math.max(X.us, X.them)}-${Math.min(X.us, X.them)}`;
    return s + (X.them === 3 && X.us === 3 ? ' · Game 7' : X.them === 3 ? ' · Win or go home' : X.us === 3 ? ' · One win from moving on' : '');
  }
  // v88: a late night carries into the next game (sim.js, GameSession)
  const glowNow = () => { const g = state && state.glow, ng = g && sim('nextGame', state); return ng && g.k === state.season + ':' + state.phase + ':' + ng.week ? g : null; };
  const colCard = () => { try { return Cg() ? Cg().hubCard(state) : ''; } catch (e) { console.error('college', e); return ''; } };
  const ordN = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  // where a team stands in its conference: { i (1-15), n, r, c }
  function seedOf(tid) {
    const c = simQ('confOf', tid), rows = c ? simQ('confStandings', state, c) || [] : [], i = rows.findIndex(r => r.team.id === tid);
    return i < 0 ? null : { i: i + 1, n: rows.length, r: rows[i], c };
  }
  // ---- HOME. Shine: what you do today comes first (play, train, rest), then the places
  // whatever is waiting on you, one line at a time: the next one shows when this one is dealt with
  function noticeHTML() {
    const L = [], add = (act, arg, pic, t, s, go) => L.push(`<button class="nt" data-act="${act}" data-arg="${arg}"><span class="nt-p">${pic}</span><span class="nt-t"><b>${t}</b><small>${s}</small></span><i>${go}</i></button>`);
    let V = null, pv = null, ex = null;
    try { V = En() && EnUI() ? En().view(state) : null; pv = V && V.pending ? En().pending(state) : null; } catch (e) { console.warn('endorse', e); }
    try { ex = sim('nextGame', state) ? simQ('extView', state) : null; } catch (e) { ex = null; }
    const pic = co => EnUI().coLogo(co, 34);
    if (pv) add('enDoor', '', pv.k === 'local' ? pic(pv.offer.co) : pv.k === 'sig' ? pic(pv.deal.co) : '🚪', pv.k === 'local' ? esc(pv.offer.co.name) + ' called' : pv.k === 'sig' ? esc(pv.deal.co.name) + ' has a surprise' : 'Knock knock', pv.k === 'local' ? esc(pv.offer.co.product) : pv.k === 'sig' ? 'Your name, on a shoe' : 'Somebody is at the door', 'OPEN');
    if (ex && !ex.none) add('pg', 'player:deals', ico('contract'), 'Extension offer', `The ${esc(ex.team.name)} want to keep you`, 'LOOK');
    if (V && V.promo) add('biz', '', pic(V.promo.deal.co), esc(V.promo.deal.co.name) + ' wants you', esc(V.promo.lab), 'LOOK');
    if (V && V.offers.length) { const o = V.offers[0]; add('biz', '', pic(o.co), `Offer from ${esc(o.co.name)}`, `${o.kind === 'shoe' ? En().money(o.amt) : En().moneyK(o.amt)} a year · ${o.left} game${o.left === 1 ? '' : 's'} to answer`, 'LOOK'); }
    if (glowNow() && !offOn()) L.push(`<div class="nt gl-c"><span class="nt-p">${glowNow().film ? '📼' : '🌙'}</span><span class="nt-t"><b>${esc(glowNow().n)}</b><small>${glowNow().e ? `+${glowNow().e} energy, ` : ''}+${glowNow().c} composure this game</small></span></div>`);
    return L.length ? L[0].replace('</button>', L.length > 1 ? `<u>+${L.length - 1}</u></button>` : '</button>') : '';
  }
  // the next seven days in a row
  function weekStrip() {
    let w = []; try { w = window.HR.Days.week(state, 7); } catch (e) { return ''; } if (!w || w.length < 2) return '';
    return `<button class="wk" data-act="pg" data-arg="today:next" aria-label="Your week">${w.map(x => { const o = x.opp && (typeof x.opp === 'object' ? x.opp : teamById(x.opp)); return `<span class="${x.today ? 'now' : ''}"><small>${x.today ? 'TODAY' : esc(x.wd.slice(0, 3).toUpperCase())}</small>${x.off || !o ? '<s></s>' : logo(o)}<u>${x.off ? 'OFF' : o ? (x.home ? '' : '@') + esc(o.abbr) : 'GAME'}</u></span>`; }).join('')}</button>`;
  }
  function homeHTML() {
    const ng = sim('nextGame', state), my = myTeam(), R = records();
    if (Sim().seasonReady(state)) return '<div class="card center hb-done"><div class="h">THE SEASON IS OVER</div><p class="dim">Press END to see how it all finished.</p></div>' + bracketBtn();
    if (ng && asDue()) return asCard();   // v65: the All-Star break: the weekend comes before the next game
    if (!ng) return `<div class="card center hb-done"><div class="h">SEASON COMPLETE</div><p class="dim">No games left on the schedule. Press NEXT for the offseason.</p></div>${bracketBtn()}`;
    if (offOn()) {   // v46: an off day
      let od = ''; try { od = ODm().todayHTML(); } catch (e) { console.error('offday', e); }
      if (od) return noticeHTML() + od.replace('</button>', '</button>' + weekStrip() + bracketBtn());
    }
    const opp = teamById(ng.opp) || {}, side = (t, cls) => `<span class="gc-t ${cls}">${logo(t)}<span><b>${esc(t.abbr)}</b><small>${rec(R, t)}</small></span></span>`;
    return `${noticeHTML()}
      <div class="gc-cap"><span>${ng.series ? `<b>${esc(ng.label)}</b> ${esc(seriesLine(ng.series, my, opp))}` : `${window.HR.Days ? esc(window.HR.Days.weekday(state)) + ' · ' : ''}<b>${esc(ng.label)}</b>`}</span><span>${ng.home ? 'Home' : 'Away'}</span></div>
      <button class="gamecard" data-act="pg" data-arg="today:next" aria-label="The next game" style="--ca:${esc(my.primary || '#3d3870')};--cb:${esc(opp.primary || '#3d3870')}">
        <span class="gc-row">${side(my, 'me')}<i class="gc-vs">${ng.home ? 'VS' : 'AT'}</i>${side(opp, 'r')}</span>
      </button>
      ${weekStrip()}${bracketBtn()}
      <div class="row2 day-acts"><button class="btn teal" data-act="train">${ico('up')}<span>TRAIN</span><small>-20${ico('energy', 'sm')}</small></button>
        <button class="btn" data-act="rest">${ico('calendar')}<span>REST</span><small>+60${ico('energy', 'sm')}</small></button></div>`;
  }
  const cap1 = s => { s = String(s || '').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
  // the game that's next: what they run, who to stop, the week around it, how the last ones went
  function pgNext() {
    const ng = sim('nextGame', state), my = myTeam(), R = records(); let out = '';
    if (ng) {
      const opp = teamById(ng.opp) || {}, oid = identityOf(opp), mid = identityOf(my), meR = mid && (mid.roles || []).find(r => r.isMe);
      let top = rosterOf(opp.id)[0]; if (oid && oid.builtAround.length) top = rosterOf(opp.id).find(x => x.id === oid.builtAround[0].id) || top;
      out += `<div class="card nx-h" style="--tc:${opp.primary}">${logo(opp, 'lg')}<div><small>${esc(ng.label)} · ${ng.home ? 'HOME' : 'AWAY'}</small><b>${esc(teamName(opp))}</b><span>${rec(R, opp)}${ng.series ? ' · ' + esc(seriesLine(ng.series, my, opp)) : ''}</span></div><button class="btn sm" data-act="teamm" data-arg="${esc(opp.id)}">TEAM</button></div>`;
      if (oid) out += `<div class="sec">SCOUTING REPORT</div><div class="card scout" style="--tc:${opp.primary}">
          <p><b>${esc(opp.name.toUpperCase())}</b> run <b class="g">${esc(oid.scheme)}</b>${oid.builtAround.length ? ` through ${esc(oid.builtAround.map(b => b.name + ' (' + b.typeLabel + ')').join(' & '))}` : ''}. Expect ${esc(oid.plays.slice(0, 2).map(x => x.name).join(' and '))}.</p>
          ${meR ? `<p class="dim">Your job: <b>${esc(meR.label)}</b>. ${esc(meR.note.charAt(0).toUpperCase() + meR.note.slice(1))}.</p>` : ''}</div>`;
      if (top) out += `<div class="sec">PLAYER TO WATCH</div><div class="plist">${personRow(top, opp)}</div>`;
      try { const w = ODm() ? ODm().weekHTML() : ''; if (w) out += `<div class="sec">YOUR WEEK</div><div class="card od-gd">${w}</div>`; } catch (e) { console.warn('week', e); }
    }
    let played = (state.schedule || []).filter(g => g.played && g.result).slice(-3).reverse();
    if (state.phase === 'playoffs') {   // v64: playoff games come from the game log
      const pl = (state.gameLog || []).filter(x => x.s === state.season && x.po).slice(-3).reverse();
      if (pl.length) played = pl.map(x => ({ opp: x.opp, home: !!x.home, po: 1, result: { us: x.us, them: x.them, win: x.us > x.them, sat: !!x.sat } })).concat(played).slice(0, 3);
    }
    const glog = state.gameLog || [], boxIdx = (g, r) => { for (let i = glog.length - 1; i >= 0; i--) { const x = glog[i]; if (x.s === state.season && !x.po === !g.po && x.opp === g.opp && x.us === r.us && x.them === r.them) return i; } return -1; };
    return out + (played.length ? `<div class="sec">LAST RESULTS<small class="r dim">TAP FOR BOX SCORE</small></div><div class="results">${played.map(g => {
      const t = teamById(g.opp), r = g.result, bi = boxIdx(g, r);
      return `<${bi >= 0 ? `button data-act="box" data-arg="${bi}"` : 'div'} class="res ${r.win ? 'w' : 'l'}"><b>${r.win ? 'W' : 'L'}</b><span>${r.us}-${r.them}</span><small>${g.home ? 'vs' : '@'} ${esc(t ? t.abbr : '?')}${r.sat ? ' · rested' : ''}</small></${bi >= 0 ? 'button' : 'div'}>`;
    }).join('')}</div>` : '') || none('No games on the schedule.');
  }
  // v112 a page that still holds more than one thing has a row to pick from at its top. Every part is in the DOM, so a link
  // or the tutorial can point at a card on any of them: reveal() opens it.
  const SUBS = {};
  function subPages(id, list) {
    list = list.filter(x => x && x[2]); if (!list.length) return none('Nothing here yet.'); if (list.length === 1) return list[0][2];
    const on = list.some(x => x[0] === SUBS[id]) ? SUBS[id] : list[0][0];
    return `<div class="subtabs snav" role="tablist" aria-label="Pages">${list.map(([k, lab]) => `<button class="btn sm ${k === on ? 'on' : ''}" role="tab" aria-selected="${k === on}" data-act="psub" data-arg="${id}:${k}">${lab}</button>`).join('')}</div>
      ${list.map(([k, , html]) => `<section class="subpg" role="tabpanel" data-sub="${id}:${k}" ${k === on ? '' : 'hidden'}>${html}</section>`).join('')}`;
  }
  function pickSub(a, keep) {
    const [id, k] = String(a).split(':'), body = $('#hub-body', ui), pg = body && $(`.subpg[data-sub="${a}"]`, body); if (!pg) return false;
    if (pg.hidden) {
      SUBS[id] = k;
      $$(`.subpg[data-sub^="${id}:"]`, body).forEach(x => { x.hidden = x !== pg; });
      $$(`.snav [data-arg^="${id}:"]`, body).forEach(b => { const on = b.dataset.arg === a; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
      const tp = $('.tabpage', body); if (tp) tp.classList.remove('still');
      if (id === 'mine') archFit(body);
    }
    if (!keep) body.scrollTop = 0;
    return true;
  }
  function reveal(el) { const pg = el && el.closest && el.closest('.subpg[hidden]'); if (pg) pickSub(pg.dataset.sub, true); return !!pg; }

  // ---- YOUR CARD, with your locker in the window of it
  const G5 = { Finishing: 'FINISH', Shooting: 'SHOOT', Playmaking: 'PLAY', Defence: 'DEFEND', Rebounding: 'BOARDS' };
  function cardHTML() {
    const p = state.player, t = myTeam() || {}, lv = sim('level', state) || { level: 1, xp: 0, next: 1 }, o = Math.round(sim('ovr', p) || 0), arch = archOf(p), me = (rosterOf(p.teamId).find(x => x && x.isMe)) || {}, S = statsOf('me'), a = S && S.cur && S.cur.reg, G = AGROUPS();
    const n = (k, v) => `<span><b>${a && a.g ? f1(v) : '-'}</b><small>${k}</small></span>`;
    return `<div class="lcd"><div class="lcd-win"><span class="lcd-o"><b data-count="${o}">${o}</b><small>OVR</small></span>${logo(t)}</div>
      <div class="lcd-in"><div class="lcd-n"><b>${esc(p.name)}</b>${me.star ? starB() : ''}<span>${esc(p.position)} · #${esc(p.number)} · age ${p.age}</span></div>
        <div class="lcd-a"><b class="t${arch.tier || 0}">${esc(String(arch.name || '').toUpperCase())}</b>${p.nickname ? `<span>“${esc(p.nickname)}”</span>` : ''}</div>
        <div class="lcd-x"><span class="tag gold">LV ${lv.level}</span><span class="xpbar"><i style="width:${clamp(lv.next ? lv.xp / lv.next : 0, 0, 1) * 100}%"></i></span><small>${lv.xp}/${lv.next} XP</small></div>
        <div class="lcd-s">${n('PPG', a && a.pts)}${n('RPG', a && a.reb)}${n('APG', a && a.ast)}</div>
        <button class="lcd-g" data-act="pg" data-arg="player:ratings" aria-label="Your ratings">${Object.keys(G).map(g => `<span style="--gc:${GCOL[g] || '#9d97c9'}"><b>${Math.round(G[g].reduce((s, k) => s + av(p, k), 0) / Math.max(1, G[g].length))}</b><small>${G5[g] || esc(g.slice(0, 6).toUpperCase())}</small></span>`).join('')}</button>
        <div class="lcd-b"><button class="btn teal" data-act="pg" data-arg="player:ratings">${p.skillPoints > 0 ? `SPEND ${Math.min(99, p.skillPoints)} SKILL POINT${p.skillPoints === 1 ? '' : 'S'}` : 'RATINGS'}</button>${LKS() ? '<button class="btn" data-act="barber">LOOK</button>' : ''}</div></div></div>`;
  }
  function pgRatings() {
    const p = state.player, G = AGROUPS(), TM = totalMax(), tot = totalOf(attrsOf(p)), full = !!TM && tot >= TM, o = Math.round(sim('ovr', p) || 0);
    return `<div class="sp-zone rz"><div class="rz-top"><div class="ovr"><b>${o}</b><small>OVR</small></div>
        <div class="sp-row ${p.skillPoints > 0 && !full ? 'has' : ''}"><small>SKILL POINTS</small><b>${p.skillPoints}</b></div>
        ${TM ? `<button class="rz-tot ${full ? 'full' : tot >= TM - 20 ? 'near' : ''}" id="tot-row" data-act="totInfo"><small>ATTRIBUTE TOTAL</small><b>${tot}<small> / ${TM}</small></b><span class="bar tot-bar"><i style="width:${clamp(tot / TM, 0, 1) * 100}%"></i></span></button>` : ''}</div>
      ${cols(Object.keys(G).map(g => {
        const ks = G[g], avg = Math.round(ks.reduce((s, k) => s + av(p, k), 0) / Math.max(1, ks.length));
        return [ks.length + 0.6, `<div class="grp" style="--gc:${GCOL[g] || '#9d97c9'}"><div class="rz-g"><span>${esc(g.toUpperCase())}</span><b>${avg}</b></div>${ks.map(k => {
          const v = av(p, k), cap = capOf(p, k), c = sim('upgradeCost', p, k) || 1, maxed = v >= cap || v >= 99, can = p.skillPoints >= c && !maxed && !full;
          return `<div class="rt" id="st-${k}">${ico(k)}<div class="rt-m"><span>${esc(ALAB(k).replace(/ Defen[cs]e$/, ' D'))}<small>max ${cap}</small></span><span class="bar cap"><i style="width:${v}%;--c:${statColor(v)}"></i><u style="left:${cap}%"></u></span></div><b style="color:${statColor(v)}">${v}</b>
            <button class="btn plus ${maxed ? 'off max' : full ? 'off lim' : can ? 'teal' : 'off'}" data-act="up" data-arg="${k}" aria-label="Raise ${esc(ALAB(k))}" aria-disabled="${can ? 'false' : 'true'}">${maxed ? '<small>MAX</small>' : full ? '<small>LIMIT</small>' : `<b>+</b><small>${c} SP</small>`}</button></div>`;
        }).join('')}</div>`];
      }))}</div>`;
  }
  // blocks of different heights in two even columns, so a page of them needs no scrolling: [[rows, html], ...], in reading order
  function cols(L) { const C = [[0, ''], [0, '']]; L.forEach(([n, h]) => { const c = C[0][0] <= C[1][0] ? C[0] : C[1]; c[0] += n; c[1] += h; }); return `<div class="cols">${C.map(c => `<div>${c[1]}</div>`).join('')}</div>`; }
  function totInfo() {
    const p = state.player, TM = totalMax(), tot = totalOf(attrsOf(p));
    modal({ title: 'ATTRIBUTE TOTAL', body: `${tot >= TM ? 'You are at the limit, so your build is set.' : `${TM - tot} rating points left before the limit.`} Nobody is great at everything: be elite somewhere and give up something else. Playing and training earn skill points. ${built(p) ? 'Your build sets each rating\'s ceiling: reach all of them and you are a 99.' : 'Your body sets each rating\'s ceiling.'}` });
  }
  function pgMyGame() {
    const p = state.player, L = p.look || {}, arch = archOf(p), TM = totalMax(), full = !!TM && totalOf(attrsOf(p)) >= TM;
    return subPages('mine', [
      ['type', 'TYPE', `<div class="card arch cmp t${arch.tier || 0}" id="arch-card"><div class="ar-top"><div class="ar-id"><div class="ar-lab"><small>ARCHETYPE</small>${tierTag(arch)}</div>
          <div class="ar-name ${nameLen(arch.name)}">${esc(arch.name)}</div></div><button class="btn qbtn" data-act="guide" aria-label="Archetype guide">?</button></div>
        ${arch.desc ? `<p>${esc(arch.desc)}</p>` : ''}${archFacts(p, arch, { hint: !full, mine: true })}${potLine(p, arch)}</div>
        <div class="card"><div class="pbody"><b>${ht(L.heightIn)}</b><b>${L.weightLb || '-'} LB</b><b class="pb-ws">WS ${ht(wsOf(L))}<small class="aw-${apeWord(apeOf(L)).toLowerCase()}">${apeTxt(apeOf(L))}</small></b><b>AGE ${p.age}</b></div>${physRow(physOf(L, attrsOf(p), p.position), 'me')}</div>`],
      ['mind', 'IMPACT', `<div class="card">${intBlock('me')}</div><div class="card">${toolsBlock({ isMe: true })}</div>`],
      ['habits', 'HABITS', myTendCard()],
      ['origin', 'ORIGIN', originCardHTML(p)],
    ]);
  }
  function pgDeals() { return extCard() + enCard() + subPages('deals', [['ct', 'CONTRACT', contractCard()], ['loy', 'LOYALTY', loyaltyCard()]]); }
  const setRow = (t, s, btn) => `<div class="card set-r"><span><b>${t}</b><small>${s}</small></span>${btn}</div>`;
  const soundRow = () => setRow('Sound', 'Music and effects', `<button class="btn ibtn" data-act="mute" aria-label="Sound">${glyph(Snd.muted ? 'mute' : 'sound')}</button>`);
  function pgSettings() {
    const go = (act, t, cls) => `<button class="btn sm ${cls || ''}" data-act="${act}">${t}</button>`;
    return soundRow() + (Dyn() ? setRow('Dynamite', 'Plays by itself before and after your games', go('dynTog', dynAuto() ? 'ON' : 'OFF', dynAuto() ? 'teal' : '')) : '')
      + setRow('Season settings', 'Difficulty, game length, how you play', go('rules', 'OPEN')) + setRow('Commissioner mode', 'Run a league of your own', go('cmGo', `${glyph('crown', '#ffd23f')} OPEN`))
      + setRow('Move this career', 'Take it to another phone or app', go('moveOut', 'MOVE')) + setRow('Start over', 'This career is gone for good', go('reset', 'RESET', 'danger'));
  }

  // ---- THE TEAM GYM (its GM and payroll pages are upstairs, in his office)
  const headPic = (look, t) => portraitURL(look, kitOf(t, ''));
  // the whole team on one screen
  function pgRoster() {
    const t = myTeam(), L = rosterOf(t.id), rm = roleMap(identityOf(t)); if (!L.length) return none('No roster yet.');
    const r0 = records()[t.id], sd = seedOf(t.id);
    return `<div class="tm-line" style="--tc:${t.primary}">${logo(t, 'sm')}<b>${esc(t.name)}</b>${stratTag(t)}<span>${r0 ? `${r0.w}-${r0.l}` : ''}${sd ? ` · ${ordN(sd.i)} ${esc(sd.c)}` : ''}</span></div><div class="ros">${L.map((p, i) => { const x = person(p, t), r = rm[p.id];
      return `<button class="rc ${x.isMe ? 'me' : ''} ${i < 5 ? 's' : ''}" data-act="pcard" data-arg="${reg({ p, team: t })}">${pfImg(x.look, kitOf(t, x.number), 'sm')}<em style="background:${statColor(x.ovr)}">${x.ovr}</em>${x.superstar ? crownB() : x.star ? starB() : ''}
        <b>${esc(x.isMe ? 'YOU' : sur(x.name))}</b><small>${esc(x.pos)}${i < 5 ? ' · STARTER' : ''}</small><small class="rl">${esc(r ? r.label : 'Deep bench')}</small></button>`; }).join('')}</div>`;
  }

  // v64 (Shine): NBA playoffs. Two conferences: 1-6 are in, 7-10 play the play-in.
  function pgStandings() {
    const S0 = Sim() || {}, CF = S0.CONFS || ['East', 'West'], me = meTid(), mine = S0.confOf ? S0.confOf(me) : CF[0], order = CF.slice().sort((x, y) => (y === mine) - (x === mine));
    // both conferences on one screen, the two lines are the playoffs and the play-in
    const col = c => `<div class="card s2"><h4>${esc(c.toUpperCase())}</h4>${(simQ('confStandings', state, c) || []).map((r, i) => `<button class="${r.team.id === me ? 'me' : ''} ${i === 6 ? 'c1' : i === 10 ? 'c2' : ''}" data-act="teamm" data-arg="${esc(r.team.id)}" aria-label="${esc(teamName(r.team))}"><i>${i + 1}</i>${logo(r.team, 'sm')}<b>${esc(r.team.abbr)}</b><span>${r.w}-${r.l}</span></button>`).join('')}</div>`;
    return `<div class="s2-w">${order.map(col).join('')}</div><p class="s2-k"><span><i></i>Playoffs</span><span class="p"><i></i>Play-in</span><span>Tap a team</span></p>`;
  }
  function pgBest() {
    const L = (simQ('leagueLeaders', state) || []).filter(e => e && e.player), rk = (e, i) => e.rank || i + 1, top = L.filter((e, i) => rk(e, i) <= 25), rest = L.filter((e, i) => rk(e, i) > 25);
    const row = (e, i) => personRow(e.player, e.team || teamById(e.player.teamId), rk(e, i), null, { mvp: e.mvp }), list = a => a.length ? `<div class="plist tight">${a.join('')}</div>` : '', rows = top.map(row);
    return mvpHead('BY MVP RATING') + subPages('best', [['a', '1-8', list(rows.slice(0, 8))], ['b', '9-16', list(rows.slice(8, 16))], ['c', '17-' + top.length, list(rows.slice(16))], ['me', 'YOU', rest.length ? list(rest.map(row)) : '']]);
  }
  function pgLeaders() { return leadersCard() || none('The first games have not been played yet.'); }
  let mvN = 12;
  function pgMoves() {
    const F = FOc(), L = simQ('leagueFinance', state) || [], mv = simQ('foMoves', state, 80) || [];
    return subPages('moves', [
      ['log', 'TRADES AND DEALS', `<div class="card mv-list">${movesList(mv.slice(0, mvN), mvN) || '<p class="dim center">No moves yet. The trade deadline is about 60% of the way through the season; free agency opens after the playoffs.</p>'}</div>${mv.length > mvN ? '<button class="btn wide" data-act="mvMore">OLDER MOVES</button>' : ''}`],
      ['pay', 'PAYROLLS', `<div class="card flush"><table class="tbl stand fo-lg"><thead><tr><th class="l">TEAM</th><th>PAYROLL</th><th class="l">STATUS</th></tr></thead><tbody>
        ${L.map(r => `<tr class="${r.team.id === meTid() ? 'me' : ''}" data-act="teamm" data-arg="${esc(r.team.id)}"><td class="l tm">${logo(r.team, 'sm')}<b>${esc(r.team.abbr)}</b><small>${esc(r.gm)}</small></td><td class="n g">${$M(r.payroll)}</td><td class="l"><span class="tag mini ${TIER_CLS[r.tier]}">${esc(F.TIERS[r.tier].short)}</span></td></tr>`).join('')}
        </tbody></table></div><p class="dim sm center">The cap is ${$M(F.CAP)}. The aprons are ${$M(F.APRON1)} and ${$M(F.APRON2)}.</p>`],
    ]);
  }
  function pgDraft() {
    const d = state.fo && state.fo.lastDraft, V = simQ('foLottery', state), cm = isCm();
    return (colCard() || '') + (cm && d && d.picks && d.picks.length ? `<button class="btn teal wide cm-draft-open" data-act="cmDraft">${yr(d.s + 1)} DRAFT · ${d.picks.length} PICKS</button>` : '')
      + (cm && state.fo && state.fo.lottery && !(V && !V.live) ? `<button class="btn wide" data-act="lotShow" data-arg="last">${yr(state.fo.lottery.s) + 1} LOTTERY · WATCH</button>` : '') + (lotteryHTML() || '<p class="dim sm center">The lottery odds show up here once every team has played a few games.</p>');
  }
  // v159 (Shine: "retired numbers, awards, record book and also the reference video for history"): the screens are in historyui.js
  let hyUI = null;
  const HY = () => hyUI || (hyUI = window.HR.HistoryUI.make({ esc, logo, ico, glyph, pfImg, bodyImg, kitOf, yr, none, subPages, isCm, teamById, q: (fn, ...a) => simQ(fn, state, ...a),
    meTid: () => isCm() ? null : meTid(), rolls: () => state.player.career.seasons.filter(e => e.honors),
    ovrBox, tree: treeHTML, draftClass: s => Cg() && !(s === state.season && !((state.col || {}).dc || {})[s]) ? Cg().classOf(s) : '', lookOf: id => { const S = Cg() && state.col && window.HR.CollegeStory.person(state, id); return S ? S.look : null; },
    known: id => id === 'me' ? !isCm() : !!(simQ('findPlayer', state, id) || (simQ('findRetired', state, id) || {}).hof || (state.col && state.col.ar && state.col.ar[id])) }));
  function openSeason(s) {
    const o = HY().season(s); if (o) modal({ title: o.title, cls: 'om', bg: 'wide', buttons: [{ label: 'CLOSE', value: true }], html: o.html });   // v167: room for the bracket
  }
  function openPastTeam(a) {   // v160: a team as it was at the end of a season
    const i = a.indexOf(':'), o = HY().roster(+a.slice(0, i), a.slice(i + 1)); if (o) modal({ title: o.title, cls: 'om', buttons: [{ label: 'BACK', value: true }], html: o.html });
  }
  function seasonTab(a, b) {
    const m = b && b.closest('.modal'); if (!m) return;
    $$('.hy-tabs .btn', m).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); }); $$('.hy-tab', m).forEach(x => { x.hidden = x.dataset.tab !== a; });
  }
  function pgTeamHistory() {
    const t = myTeam(), T = HY().team(t.id, true);
    return subPages('tmh', [['all', 'ALL TIME', historyCard(t) + T.top], ['recs', 'RECORDS', T.recs], ['years', 'YEAR BY YEAR', T.yrs]]);
  }
  function pgHall() {
    const H = simQ('leagueHistory', state) || { champions: [], legends: [] };
    const legs = (H.legends || []).map(e => { const L = e.legend, t = e.team; return `<button class="card fh-row" data-act="teamm" data-arg="${esc(t.id)}" style="--tc:${t.primary}">${pfImg(L.look || {}, kitOf(t, L.number), 'sm')}
        <span class="fh-lid"><b class="fh-nick">“${esc(L.nick)}”</b><span class="fh-name">${esc(L.name)}${L.isMe ? ' <span class="tag you">YOU</span>' : ''}</span>
        <span class="fh-res">${logo(t, 'xs')}${esc(t.abbr)} · ${yr(L.season)} · ${L.yrs} yrs · ${L.as}× AS · ${L.rings} title${L.rings === 1 ? '' : 's'}</span></span></button>`; }).join('');
    const X = HY(); return subPages('hof', [
      ['hall', 'HALL OF FAME', hallHTML()],
      ['numbers', 'NUMBERS', X.numbers()],
      ['legends', 'LEGENDS', `<div class="sec">${(H.legends || []).length} OF 30 TEAMS HAVE ONE</div>` + (legs || none('No franchise legends yet. It takes 20 seasons with one team, plus 12 All-Star picks and a title, 14 All-Star picks, or 2 titles.'))],
    ]);
  }

  // ---- THE CITY
  // v35 (Shine): the STORE became the CITY: the hub of your professional life. v36: its stores (stores.js)
  const City = () => window.HR && window.HR.City;
  const cityPic = k => { const C = City(); try { return C && C.thumb ? C.thumb(k, myTeam() || {}) : ''; } catch (e) { return ''; } };
  function cityList() {
    const St = window.HR && window.HR.Stores, col = { shoes: '#2ec4b6', jewelry: '#ffd23f', designer: '#d95ad0', homes: '#5ee08a' };
    return [{ k: 'bank', name: 'THE BANK', c: '#ffd23f' }, { k: 'agency', name: 'THE AGENCY', c: '#5cc8ff' }].concat(St ? St.LIST.map(k => ({ k, st: St.STORES[k], name: St.STORES[k].name.toUpperCase(), c: col[k] || '#ff8a3f' })) : []);
  }
  function cityFront() {
    const M = Mn(); if (!M) return none('The city is closed.'); const lv = M.loanView(state), h = M.held(state), left = Math.max(0, h.of - h.games);
    return `<div class="card cy-front"><div class="cy-money"><div><small>IN THE BANK</small><b class="${myCash() > 0 ? 'g' : ''}">${esc(cyUsd(myCash()))}</b></div><div><small>YOU OWE</small><b class="${lv.debt ? 'r' : ''}">${esc(cyUsd(lv.debt))}</b></div>
        <div><small>PAYDAY</small><b>${state.phase === 'offseason' ? 'NEXT SEASON' : `${left} GAME${left === 1 ? '' : 'S'}`}</b></div></div>
      <p class="cy-note">Your salary${h.extra ? ` and ${esc(usd(h.extra))} in bonuses, merch and endorsements` : ' and bonuses'} ${state.phase === 'offseason' ? 'start building up again next season' : 'are paid out when the season ends'}.</p></div>`;
  }
  const cyUsd = v => Math.abs(v) >= 1e7 ? usdS(v) : usd(v);
  function cityTiles() {
    const M = Mn(); if (!M) return []; const lv = M.loanView(state), A = M.agentOf(state), TAG = { shoes: 'Sneakers', jewelry: 'Jewelry', designer: 'Clothes', homes: 'Homes' };
    return cityList().map(s => { const n = s.st && M.owned ? M.owned(state, s.k).length : 0, pic = cityPic(s.k);
      return { act: 'cityGo', arg: s.k, c: s.c, pic: 1, art: pic ? `<img src="${pic}" alt="">` : 'city', name: esc(s.name),
        sub: s.k === 'bank' ? (lv.debt ? `You owe ${esc(usdS(lv.debt))}` : 'Loans') : s.k === 'agency' ? (A ? esc(A.name) : 'Get an agent') : TAG[s.k] || '', n: n ? 'OWN ' + n : '' }; });
  }

  // ---- TV
  function tvEps() {
    const st = dynStatus(), D = Dyn(), o = { st, pre: null, post: null, league: null }; if (!D || !DynShow()) return o;
    try { o.pre = st && st.preKey ? D.pre(state) : null; } catch (e) { console.warn('dynamite', e); }
    try { o.post = st && st.hasPost ? D.post(state) : null; } catch (e) { console.warn('dynamite', e); }
    try { o.league = pendingShow() ? null : D.league(state); } catch (e) { console.warn('dynamite', e); }
    return o;
  }
  function tvFront() {
    const E = tvEps(), lead = (E.pre && !E.st.preSeen) || !E.post ? E.pre : E.post, h = (lead && lead.head) || (E.league && E.league.head);
    return h ? `<div class="card dyn-line tv-say">${esc(h.title || 'The desk is live')}${h.line ? `<small>${esc(h.line)}</small>` : ''}</div>` : '';
  }
  function tvTiles() {
    const E = tvEps(), st = E.st || {}, U = TwUI(), n = U ? U.badge(state) : 0, wt = (k, ep, seen, name, on, off, c) => ({ act: ep ? 'dynWatch' : 'tvOff', arg: k, c, art: 'play', name, sub: ep ? (seen ? 'Watch it again' : on) : off, n: ep && !seen ? 'NEW' : '', off: !ep });
    return [
      isCm() ? null : wt('pre', E.pre, st.preSeen, 'TIP-OFF', 'Before your game', 'Before your next game', '#ff5a4e'), isCm() ? null : wt('post', E.post, st.postSeen, 'THE FALLOUT', 'After your game', 'After your next game', '#ffb347'),
      E.league ? { act: 'dynWatch', arg: 'league', c: '#7a5cff', art: 'trophy', name: 'HTV REPORT', sub: 'All 30 teams', n: state.dyn && state.dyn.seen.desk === E.league.key ? '' : 'NEW' } : null,
      U ? { act: 'tw', c: '#2ea8ff', art: '<i class="tw-logo"></i>', name: 'TWEETER', sub: 'What they say', n: n ? (n > 99 ? '99+' : n) : '' } : null,
    ];
  }
  function pgNews() { return `<div class="card cm-news"><ul>${(state.news || []).slice(0, 10).map(n => `<li>${esc(n.text)}</li>`).join('') || '<li>Nothing yet.</li>'}</ul></div>`; }

  // ---- THE PARK
  function parkTiles() {
    return [{ act: 'lab', c: '#ff8a1f', art: `<img src="${ballURL()}" alt="">`, name: '1V1 LAB', sub: 'Your mirror or The Tank' }, { act: 'exh', c: '#2ec4b6', art: 'team', name: 'EXHIBITION', sub: 'Watch any two teams' }];
  }
  // v102 (Shine): the draft lottery. The table under the standings (the odds if the season ended today, or the result)
  // and the show itself, which plays once when you walk into the front office after the season and can be watched again.
  function lotteryHTML(last) {
    const V = simQ('foLottery', state, last); if (!V || (V.live && !(V.rows || []).some(r => r.w + r.l >= 8))) return '';
    const me = meTid(), P = window.HR.Lottery.pct;
    const row = r => { const t = teamById(r.id), o = teamById(r.own) || t, d = r.seed - r.pick, mv = V.live || r.out ? '' : d > 0 ? ` <i class="up">▲${d}</i>` : d < 0 ? ` <i class="dn">▼${-d}</i>` : '';
      return `<tr class="${r.own === me || r.id === me ? 'me' : ''}" data-act="teamm" data-arg="${esc(t.id)}"><td class="n">${V.live ? r.seed : r.pick}</td><td class="l tm">${logo(t, 'sm')}<b>${esc(t.abbr)}</b>${o.id !== t.id ? `<small>TO ${esc(o.abbr)}</small>` : ''}${r.tank ? '<small>TANK</small>' : ''}${mv}</td><td class="n">${r.w}-${r.l}</td><td class="n">${r.balls || '-'}</td><td class="n g">${r.out ? 'APRON' : P(r.p1)}</td>${V.live ? `<td class="n">${r.out ? '-' : P(r.p5)}</td>` : ''}</tr>`; };
    const bans = V.live ? V.rows.filter(r => r.no1 || r.no5).map(r => `The ${esc(teamById(r.id).name)} pick can't ${r.no5 ? 'land in the top five after two years in a row there' : 'be #1 two years in a row'}. `).join('') : '';
    return `<div class="sec">DRAFT LOTTERY · ${V.live ? 'ODDS TODAY' : yr(V.season) + 1}</div>
      <div class="card flush"><table class="tbl stand lt-tbl"><thead><tr><th>${V.live ? '#' : 'PICK'}</th><th class="l">TEAM</th><th>W-L</th><th>BALLS</th><th>#1</th>${V.live ? '<th>TOP 5</th>' : ''}</tr></thead><tbody>${V.rows.map(row).join('')}</tbody></table></div>
      ${V.live ? '' : `<button class="btn wide teal" data-act="lotShow" data-arg="${last ? 'last' : ''}">WATCH THE LOTTERY</button>`}
      <p class="dim sm center">${bans}Every lottery pick is drawn. The 3 worst records get 2 balls each and can't fall past #12, the other teams that miss the play-in get 3, the 9 and 10 seeds get 2, and the teams that lose the 7-8 play-in games get 1. A payroll above ${$M(FOc().APRON1)} means no balls.</p>`;
  }
  async function lotteryShow(last, label) {
    const V = simQ('foLottery', state, last); if (!V || V.live || !window.HR.Lottery) return;
    scene('sleep', true);
    try { await window.HR.Lottery.play({ view: V, me: meTid(), year: yr(V.season) + 1, teamById, logo, Snd, reduced: reduced || dbgFast, app, doneLabel: label || 'DONE' }); }
    catch (e) { console.error('lottery', e); }
    scene('sleep', false);
    if (!V.seen) sim('foLotterySeen', state);
  }
  // v64: the playoff bracket. Play-in, then each conference's rounds, then the Finals. Your matchup is highlighted.
  // on a page of its own: one conference at a time, with the Finals under both
  function bracketPages(PV) {
    const me = PV.conf, C = Object.keys(PV.confs).filter(c => PV.confs[c]).sort((x, y) => (y === me) - (x === me));
    return subPages('po', [['all', 'BRACKET', treeHTML(PV) + '<p class="dim sm center">Tap a series for its games.</p>']].concat(C.map(c => [c.toLowerCase(), c.toUpperCase(), bracketHTML(PV, c)])));
  }
  function bracketHTML(PV, only) {
    const me = meTid();
    const side = (t, seed, w, won, lost) => t ? `<span class="bk-t ${t.id === me ? 'me' : ''} ${won ? 'won' : ''} ${lost ? 'lost' : ''}"><i>${seed || ''}</i>${logo(t, 'xs')}<b>${esc(t.abbr)}</b><em>${w != null ? w : ''}</em></span>` : '<span class="bk-t tbd"><i></i><b>TBD</b><em></em></span>';
    const mu = (m, lab) => !m ? '' : `<div class="bk-m ${m.mine ? 'mine' : ''} ${m.done ? 'done' : ''}">${lab ? `<small>${esc(lab)}</small>` : ''}
        ${side(m.a, m.seedA, m.need > 1 ? m.wa : (m.done ? (m.winner === m.a.id ? 'W' : 'L') : ''), m.winner === m.a.id, m.done && m.winner !== m.a.id)}
        ${side(m.b, m.seedB, m.need > 1 ? m.wb : (m.done ? (m.winner === m.b.id ? 'W' : 'L') : ''), m.winner === m.b.id, m.done && m.winner !== m.b.id)}
        ${m.need > 1 ? `<small class="bk-st">${m.wa || m.wb ? esc(m.status) : 'Best of 7'}</small>` : ''}</div>`;
    const TBD = '<div class="bk-m tbd"><span class="bk-t tbd"><i></i><b>TBD</b><em></em></span><span class="bk-t tbd"><i></i><b>TBD</b><em></em></span><small class="bk-st">&nbsp;</small></div>';
    const PI_LAB = { '78': '7 VS 8 · WINNER IS THE 7 SEED', '910': '9 VS 10 · LOSER IS OUT', '8': 'FOR THE 8 SEED' };
    const conf = c => {
      const X = PV.confs[c]; if (!X) return '';
      const col = (list, n) => `<div class="bk-col">${Array.from({ length: n }, (_, i) => mu(list[i]) || TBD).join('')}</div>`;
      return `<div class="bk-conf"><div class="bk-cn">${esc(c.toUpperCase())}</div>
        ${X.playin.length ? `<div class="bk-pi"><div class="bk-h">PLAY-IN</div>${X.playin.map(m => mu(m, PI_LAB[m.pi] || '')).join('')}</div>` : ''}
        <div class="bk-cols"><div class="bk-h">FIRST ROUND</div><div class="bk-h">CONF SEMIS</div><div class="bk-h">CONF FINALS</div>${col(X.r1, 4)}${col(X.r2, 2)}${col(X.r3, 1)}</div></div>`;
    };
    const head = PV.champion ? `<div class="bk-champ" style="--tc:${PV.champion.primary}">${logo(PV.champion, 'lg')}<span><small>SEASON ${state.season} CHAMPIONS</small><b>${esc(PV.champion.city + ' ' + PV.champion.name)}</b></span></div>`
      : `<div class="bk-now"><small>NOW</small><b>${esc(String(PV.roundName).toUpperCase())}</b>${PV.mine ? `<span>${esc(PV.mine.status || (PV.mine.need > 1 ? 'Series starts next game' : 'One game'))}</span>` : PV.alive || state.commish ? '' : '<span>Your season is over</span>'}</div>`;
    const myC = PV.conf, CF = Object.keys(PV.confs).filter(c => !only || c === only).sort((x, y) => (y === myC) - (x === myC));
    return `${only ? '' : `<div class="sec">${glyph('crown', '#ffd23f')} PLAYOFFS · SEASON ${state.season}</div>`}
      <div class="card bracket">${head}${CF.map(conf).join('')}
        <div class="bk-conf bk-fin"><div class="bk-cn">FINALS · BEST OF 7</div>${PV.final ? mu(PV.final) : TBD}</div>
      </div>`;
  }
  // v167 (Shine: "Add a view playoff bracket button and also have a bracket tab when seeing season history", with a picture of the real one):
  // the whole bracket on one screen. West on the left, East on the right, the trophy and the Finals in the middle; whoever lost goes dark.
  // V is Sim.playoffView (this season) or History.bracket (a past one). o: { tag (keeps one bracket's series apart from another's), year }
  const BK = {}, BK_ROUND = ['PLAY-IN', 'FIRST ROUND', 'CONFERENCE SEMIFINALS', 'CONFERENCE FINALS', 'THE FINALS'], BK_PAIRS = [[1, 8], [4, 5], [3, 6], [2, 7]], BK_PI = { '78': '7 VS 8', '910': '9 VS 10', '8': 'FOR 8TH' };
  const bkWon = m => m && m.winner && m.a && m.b ? (m.winner === m.a.id ? m.a : m.b) : null;
  function treeHTML(V, o) {
    o = o || {}; const me = isCm() ? null : meTid(), tag = o.tag || 'now', C = Object.keys(V.confs || {}), L = C.includes('West') ? 'West' : C[0], R = C.find(c => c !== L), confOf = t => simQ('confOf', t.id);
    Object.keys(BK).forEach(k => { if (k.split(':')[0] === tag) delete BK[k]; });
    const seedW = m => m.winner === m.a.id ? m.seedA : m.seedB, open = (a, b, sa, sb) => ({ a, b, seedA: sa, seedB: sb, wa: 0, wb: 0, need: 4, games: [], open: 1 });
    // a series that is not set yet still shows whoever is already through to it
    const part = (x, y) => { const a = bkWon(x), b = bkWon(y); return a || b ? open(a, b, a ? seedW(x) : 0, b ? seedW(y) : 0) : null; };
    const rounds = c => {
      const X = V.confs[c] || {}, S8 = X.seeds || [], pw = k => bkWon((X.playin || []).find(m => m && m.pi === k)), at = n => n <= 6 ? (S8[n - 1] || {}).team || null : pw(n === 7 ? '78' : '8');
      let r1 = (X.r1 || []).filter(Boolean); if (r1.length < 4) r1 = S8.length >= 6 ? BK_PAIRS.map(p => open(at(p[0]), at(p[1]), p[0], p[1])) : [null, null, null, null];
      const r2 = [0, 1].map(i => (X.r2 || [])[i] || part(r1[2 * i], r1[2 * i + 1])), r3 = [(X.r3 || [])[0] || part(r2[0], r2[1])];
      return [r1, r2, r3];
    };
    const cell = (t, seed, w, m, side) => {
      if (!t) return '<span class="bt-t tbd"></span>'; const bits = [`<i>${seed || ''}</i>`, logo(t), `<b>${m.open ? '' : w}</b>`];
      return `<span class="bt-t ${m.winner ? (m.winner === t.id ? 'w' : 'l') : ''} ${t.id === me ? 'me' : ''}">${(side === 'R' ? bits.reverse() : bits).join('')}</span>`;
    };
    const say = m => `${m.a.name} ${m.wa}, ${m.b.name} ${m.wb}`;
    const mu = (m, side, r, c, i) => {
      if (!m || (!m.a && !m.b)) return '<div class="bt-m"><span class="bt-t tbd"></span><span class="bt-t tbd"></span></div>';
      if (!m.a || !m.b) return `<div class="bt-m">${cell(m.a, m.seedA, m.wa, m, side)}${cell(m.b, m.seedB, m.wb, m, side)}</div>`;
      const k = tag + ':' + r + (c || '') + i; BK[k] = { m, r, c, kept: V.kept !== false };
      return `<button class="bt-m" data-act="bkser" data-arg="${esc(k)}" aria-label="${esc(say(m))}">${cell(m.a, m.seedA, m.wa, m, side)}${cell(m.b, m.seedB, m.wb, m, side)}</button>`;
    };
    const A = rounds(L), B = R ? rounds(R) : [[null, null, null, null], [null, null], [null]];
    const col = (list, r, side, c) => `<div class="bt-c r${r} ${side}">${list.map((m, i) => `<div class="bt-s">${mu(m, side, r, c, i)}</div>`).join('')}</div>`;
    // the Finals: the West's champion on the left, whoever has home court
    let F = V.final || part(A[2][0], B[2][0]); if (F && F.a && F.b && confOf(F.a) !== L && confOf(F.b) === L) F = Object.assign({}, F, { a: F.b, b: F.a, seedA: F.seedB, seedB: F.seedA, wa: F.wb, wb: F.wa, games: (F.games || []).map(g => [g[1], g[0], g[2] ? 0 : 1]) });
    else if (F && F.open && F.a && !F.b && confOf(F.a) !== L) F = open(null, F.a, 0, F.seedA);
    const ft = (t, seed, w) => t ? `<span class="bt-ft ${F.winner ? (F.winner === t.id ? 'w' : 'l') : ''} ${t.id === me ? 'me' : ''}"><i>${seed || ''}</i>${logo(t)}<b>${F.open ? '' : w}</b></span>` : '<span class="bt-ft tbd"></span>';
    const fk = tag + ':4'; if (F && F.a && F.b) BK[fk] = { m: F, r: 4, c: '', kept: V.kept !== false };
    const fin = !F ? '<div class="bt-f"><span class="bt-ft tbd"></span><span class="bt-ft tbd"></span></div>' : F.a && F.b ? `<button class="bt-f" data-act="bkser" data-arg="${esc(fk)}" aria-label="The Finals: ${esc(say(F))}">${ft(F.a, F.seedA, F.wa)}${ft(F.b, F.seedB, F.wb)}</button>` : `<div class="bt-f">${ft(F.a, F.seedA, F.wa)}${ft(F.b, F.seedB, F.wb)}</div>`;
    const ch = V.champion, year = o.year || yr(state.season);
    const foot = ch ? `<div class="bt-ch won" style="--tc:${esc(ch.primary)}"><small>${esc(year)}</small><b>CHAMPIONS</b><span>${esc(ch.city + ' ' + ch.name)}</span></div>` : `<div class="bt-ch"><small>${esc(year)} PLAYOFFS</small><b>${esc(String(V.roundName || 'Playoffs').toUpperCase())}</b></div>`;
    const pin = c => { const P = ((V.confs[c] || {}).playin || []).filter(Boolean); if (!P.length) return '';
      const tm = (t, v, m) => `<span class="${m.winner ? (m.winner === t.id ? 'w' : 'l') : ''} ${t.id === me ? 'me' : ''}">${esc(t.abbr)}${v == null ? '' : ' ' + v}</span>`;
      return `<div><small>${esc(c.toUpperCase())} PLAY-IN</small>${P.map(m => { const g = (m.games || [])[0]; return `<p><i>${BK_PI[m.pi] || ''}</i>${tm(m.a, g ? g[0] : null, m)}${tm(m.b, g ? g[1] : null, m)}</p>`; }).join('')}</div>`; };
    const play = pin(L) + (R ? pin(R) : '');
    return `<div class="bt"><div class="bt-hd"><b>${esc(String(L || '').toUpperCase())}</b><b>${esc(String(R || '').toUpperCase())}</b></div>
      <div class="bt-rl"><span>ROUND 1</span><span>SEMIS</span><span class="cf">CONF FINALS</span><span></span><span class="cf">CONF FINALS</span><span>SEMIS</span><span>ROUND 1</span></div>
      <div class="bt-g">${col(A[0], 1, 'L', L)}${col(A[1], 2, 'L', L)}${col(A[2], 3, 'L', L)}
        <div class="bt-c fin"><div class="bt-cup">${ico('trophy', 'lg')}<small>THE FINALS</small></div>${fin}${foot}</div>
        ${col(B[2], 3, 'R', R)}${col(B[1], 2, 'R', R)}${col(B[0], 1, 'R', R)}</div>
      ${play ? `<div class="bt-pi">${play}</div>` : ''}</div>`;
  }
  const bracketBtn = cls => simQ('playoffView', state) ? `<button class="btn bk-open ${cls || ''}" data-act="bracket">${ico('trophy', 'sm')}<span>VIEW PLAYOFF BRACKET</span></button>` : '';
  function openBracket() {
    const V = simQ('playoffView', state); if (!V) return;
    modal({ title: yr(state.season) + ' PLAYOFFS', cls: 'om bkm', bg: 'wide', buttons: [{ label: 'CLOSE', value: true }], html: treeHTML(V) + '<p class="dim sm center">Tap a series for its games.</p>' });
  }
  // one series, game by game
  function openSeries(k) {
    const x = BK[k]; if (!x) return; const m = x.m, A = m.a, B = m.b, w = bkWon(m), hi = Math.max(m.wa, m.wb), lo = Math.min(m.wa, m.wb), G = m.games || [];
    const st = w ? `${w.name} win ${hi}-${lo}` : m.wa === m.wb ? (hi ? `Series tied ${hi}-${lo}` : 'Best of 7') : `${(m.wa > m.wb ? A : B).name} lead ${hi}-${lo}`;
    const side = (t, seed, n) => `<button class="bs-t ${w ? (w === t ? 'w' : 'l') : ''}" data-act="teamm" data-arg="${esc(t.id)}">${logo(t, 'lg')}<span>${seed ? `<i>#${seed}</i> ` : ''}${esc(t.name)}</span></button>`;
    const row = (g, i) => `<li><i>GAME ${i + 1}</i><span class="${g[0] > g[1] ? 'w' : ''}">${esc(A.abbr)} <b>${g[0]}</b></span><span class="${g[1] > g[0] ? 'w' : ''}"><b>${g[1]}</b> ${esc(B.abbr)}</span><small>at ${esc((g[2] ? A : B).abbr)}</small></li>`;
    modal({ title: BK_ROUND[x.r] + (x.c ? ' · ' + String(x.c).toUpperCase() : ''), cls: 'om', buttons: [{ label: 'BACK', value: true }],
      html: `<div class="bs-h">${side(A, m.seedA)}<b class="bs-sc">${m.wa}<s>-</s>${m.wb}</b>${side(B, m.seedB)}</div><p class="bs-st">${esc(st)}</p>
        ${G.length ? `<ol class="bs-g">${G.map(row).join('')}</ol>` : `<p class="dim center">${w ? (x.kept ? 'The scores of this series are not on file.' : 'The scores of this series were never saved. Seasons from now on keep every game.') : 'The series has not started.'}</p>`}` });
  }
  // v37 (Shine): the Hall of Fame. All-Star 1 · All-League 3.5 · MVP 10 · title 5; 15 points gets a player in when he
  // retires. Your own case, the inductees, and the active locks.
  function hallHTML() {
    const V = simQ('hallView', state); if (!V) return '';
    const P = V.pts, me = V.me, pct = clamp(me.pts / V.bar * 100, 0, 100);
    const row = (x, tag) => { const t = x.team, kit = kitOf(t, x.number);
      return `<button class="card fh-row hof-row ${tag === 'in' ? 'in' : ''}" data-act="pcid" data-arg="${esc(x.pid)}" style="--tc:${t ? t.primary : '#9d97c9'}">${pfImg(x.look || {}, kit, 'sm')}
        <span class="fh-lid">${x.nick ? `<b class="fh-nick">“${esc(x.nick)}”</b>` : ''}<span class="fh-name">${esc(x.name)}${x.isMe ? ' <span class="tag you">YOU</span>' : ''}</span>
        <span class="fh-res">${t ? logo(t, 'xs') + esc(t.abbr) + ' · ' : ''}${tag === 'in' ? 'CLASS OF S' + x.cls : 'ACTIVE · AGE ' + x.age}</span>
        <span class="hof-res">${esc(x.res)}</span><span class="hof-tw">VIEW PROFILE ›</span></span><span class="hof-pts"><b>${x.pts}</b><small>PTS</small></span></button>`; };
    return `<div class="sec">${glyph('crown', '#ffd23f')} HALL OF FAME · ${V.hof.length} INDUCTED</div>
      ${isCm() ? '' : `<div class="card hof-case ${me.locked ? 'lock' : ''}"><small class="co-lab">YOUR HALL OF FAME CASE</small>
        <div class="hof-meter"><b>${me.pts}</b><span>/ ${V.bar} PTS</span></div>
        <div class="bar"><i style="width:${pct}%;--c:var(--gold)"></i></div>
        <p>${me.locked ? 'You are a lock. You go in the day you retire.' : me.pts ? `${me.need} more point${me.need === 1 ? '' : 's'} and you are a lock.` : 'No honors yet. Every one of them counts.'} <span class="dim">${esc(me.res)}</span></p>
        <div class="hof-key"><span>ALL-STAR <b>${P.as}</b></span><span>ALL-LEAGUE 1ST <b>${P.alg}</b></span><span>2ND <b>${P.alg2}</b></span><span>3RD <b>${P.alg3}</b></span><span>MVP <b>${P.mvp}</b></span><span>TITLE <b>${P.ring}</b></span></div></div>`}
      ${V.hof.map((x, i) => HY().plaque(x, i)).join('') || `<div class="card dim center">Nobody has been inducted yet. A player with ${V.bar}+ points gets in when he retires.</div>`}
      ${V.locks.length ? `<div class="sec">FUTURE HALL OF FAMERS · ${V.locks.length}</div>${V.locks.map(x => row(x, 'lock')).join('')}` : ''}
      ${V.watch.length ? `<div class="sec">ON THE BUBBLE</div>${V.watch.map(x => row(x, 'watch')).join('')}` : ''}`;
  }
  async function cityGo(kind) {
    const C = City(); if (!C || !state) { toast('The city is closed', 'bad'); return; }
    const from = document.body.classList.contains('mode-office') ? 'office' : 'hub';
    let r = null;
    try { r = C.open(kind, { app, Snd, state, save, music, toast, from }); } catch (e) { console.error(e); toast('Could not open that', 'bad'); return; }
    if (!r || !r.promise) return;
    try { await r.promise; } catch (e) { console.warn('city', e); }
    save();
    if (from === 'office') { if (FOc()) renderOffice(); else renderOffers(); }
    else { renderTop(); renderTab(true); }
  }
  // the season's pay, the day it lands (the summary shows it once)
  function paydayCard() {
    const M = Mn(); if (!M) return '';
    const L = M.lastPayday(state); if (!L || L.s !== state.season) return '';
    const fresh = !L.seen; M.seePayday(state); save();
    const row = (lab, v, cls) => `<div class="pd-row ${cls || ''}"><span>${lab}</span><b>${v}</b></div>`;
    return `<div class="card payday ${fresh ? 'fresh' : ''}"><small class="co-lab">${ico('cash', 'sm')} PAYDAY · SEASON ${L.s}</small>
      ${row('Salary and bonuses', '+' + esc(usd(L.team)))}
      ${L.merch ? row('Merch royalties', '+' + esc(usd(L.merch))) : ''}
      ${L.end ? row('Endorsements', '+' + esc(usd(L.end))) : ''}
      ${L.loan ? row('Loan repayment', '−' + esc(usd(L.loan)), 'out') : ''}
      ${(L.seized || []).length ? row(`The bank took ${L.seized.length === 1 ? esc(L.seized[0].name) : L.seized.length + ' things you own'}`, esc(usd(L.seizedV)) + ' off the debt', 'out') : ''}
      ${L.back ? row('Left over from the sale', '+' + esc(usd(L.back))) : ''}
      ${L.late ? row('Unpaid loan grows 8%', '+' + esc(usd(L.late)) + ' owed', 'out') : ''}
      ${L.ins ? row(`Jewelry insurance (${L.insN} piece${L.insN === 1 ? '' : 's'})`, '−' + esc(usd(L.ins)), 'out') : ''}
      ${L.hfee ? row(`Property tax and upkeep (${L.hfeeN} home${L.hfeeN === 1 ? '' : 's'})`, '−' + esc(usd(L.hfee)), 'out') : ''}
      ${L.fee ? row(`${esc(L.agent || 'Agent')}'s fee (next season)`, '−' + esc(usd(L.fee)), 'out') : ''}
      <div class="pd-tot"><small>IN THE BANK</small><b data-count="${Math.round(L.cash)}" data-fmt="money">${esc(usd(L.cash))}</b></div>
      ${(L.seized || []).length > 1 ? `<p class="pd-note r">Taken by the bank: ${L.seized.map(x => esc(x.name) + ' (' + esc(usd(x.price)) + ')').join(', ')}.</p>` : ''}
      ${L.defaulted ? `<p class="pd-note r">You couldn't pay the bank back. Your public image took a ${L.hit} point hit${L.debt ? ', and the debt that\'s left will keep hurting it' : ''}. Sponsors notice.</p>` : ''}
      ${L.insOwed ? `<p class="pd-note r">You couldn't cover ${esc(usd(L.insOwed))} of the jewelry insurance, so the bank paid it and added it to what you owe.</p>` : ''}
      ${L.hfeeOwed ? `<p class="pd-note r">You couldn't cover ${esc(usd(L.hfeeOwed))} of your homes' property tax and upkeep, so the bank paid it and added it to what you owe.</p>` : ''}
      ${L.debt ? `<p class="pd-note">You still owe the bank ${esc(usd(L.debt))}.</p>` : ''}
      ${L.left ? `<p class="pd-note r">${esc(L.left.name)} couldn't be paid (${esc(usd(L.left.fee))}) and dropped you as a client.</p>` : ''}
    </div>`;
  }
  const pgEarn = r => r && r.pay ? Math.round((r.pay.bon || 0) + (r.pay.merch || 0)) : 0;
  // your season and career numbers and every game: PLAYER > STATS
  function myStatsHTML() {
    const S = statsOf('me');
    return S ? subPages('stats', [['now', 'THIS SEASON', `<div class="card pst mine">${seasonStrip(S)}${gamesBlock(S, true, true)}</div>`], ['all', 'CAREER', `<div class="card pst mine">${careerBlock(S, true)}</div>`]]) : '<div class="card dim center">Your numbers show up here after your first game.</div>';
  }
  // v24.1 (Shine): the CAREER tab lives inside PLAYER (v112: as its CAREER page)
  function careerHTML() {
    const p = state.player, seasons = (p.career && p.career.seasons) || [], sl = state.seasonLine || {};
    const d = (a, b) => b ? (a / b).toFixed(1) : '0.0';
    const past = seasons.filter(s => s.season !== state.season), curE = seasons.find(s => s.season === state.season);
    const cur = (state.schedule || []).filter(g => g.played && g.result), cw = cur.filter(g => g.result.win).length;
    const curRow = curE || { season: state.season, teamId: p.teamId, gp: sl.gp, pts: sl.pts, reb: sl.reb, ast: sl.ast, w: cw, l: cur.length - cw };
    const tot = past.concat([curRow]).reduce((t, s) => { ['gp', 'pts', 'reb', 'ast'].forEach(k => t[k] += s[k] || 0); return t; }, { gp: 0, pts: 0, reb: 0, ast: 0 });
    const ab = id => { const t = teamById(id); return t ? esc(t.abbr) : '?'; };
    const yr = n => simQ('yearOf', n) || n, fin = r => !r || r === 'In progress' ? 'IN PROGRESS' : String(r).toUpperCase();
    const row = (s, c) => `<tr class="${c || ''}"><td>${yr(s.season)}</td><td>${ab(s.teamId)}</td><td class="n">${s.w || 0}-${s.l || 0}</td><td class="l fin ${/champ/i.test(s.result || '') ? 'ch' : ''}">${esc(fin(s.result))}</td></tr>`;
    const awards = [];
    seasons.forEach(s => (s.awards || []).forEach(a => awards.push([s.season, a])));
    return `<div class="card totals">
        <div><b data-count="${state.season}">${state.season}</b><small>SEASON</small></div>
        <div><b data-count="${tot.pts}">${tot.pts}</b><small>POINTS</small></div>
        <div><b>${d(tot.pts, tot.gp)}</b><small>PPG</small></div>
        <div><b data-count="${p.fame || 0}">${p.fame || 0}</b><small>FAME</small></div>
        ${p.fans != null ? `<div><b>${fansTxt(p.fans)}</b><small>FANS</small></div>` : ''}
      </div>` + subPages('career', [
      ['seasons', 'SEASONS', `<div class="card flush"><table class="tbl career"><thead><tr><th>YEAR</th><th>TM</th><th>W-L</th><th class="l">FINISH</th></tr></thead><tbody>
        ${past.map(s => row(s)).join('')}${row(curRow, 'cur')}
      </tbody></table></div>`],
      ['honours', 'HONOURS', `${(() => { const h = simQ('myHonors', state) || {}, x = { as: h.asAll || 0, rings: h.ringsAll || 0, yrs: h.yrs || 0 }; const why = p.nickname ? (simQ('nickWhy', p, true) || '') : '';
        return `<div class="sec">HONOURS</div><div class="card myhon">${p.nickname ? `<div class="mh-nick ${p.legendOf ? 'lg' : ''}">“${esc(p.nickname)}”<small>${esc(why)}</small></div>` : `<div class="mh-nick none">No nickname yet<small>Crack the league's top 15, or be the best in the league at one skill</small></div>`}${honorsHTML(x, myTeam()) || '<div class="dim sm">No All-Star picks or titles yet.</div>'}</div>`; })()}
      <div class="sec">AWARDS</div>
      ${awards.length ? `<div class="card awards">${awards.map(([s, a]) => `<div class="aw">${ico('trophy')}<span>${esc(a)}</span><small>S${s}</small></div>`).join('')}</div>`
        : `<div class="card dim center">No awards yet. Go earn some.</div>`}`],
    ]);
  }

  // hub actions
  function doTrain(after) {
    const G = AGROUPS(), p = state.player;
    if (p.energy < 20) { toast('Too tired to train. Rest first!', 'bad'); return; }
    const gavg = g => Math.round(G[g].reduce((s, k) => s + av(p, k), 0) / Math.max(1, G[g].length));
    modal({ title: 'TRAINING', cls: 'picker', buttons: [{ label: 'CANCEL', value: null }],
      html: `<div class="m-body">Pick a drill. Costs 20 energy, earns XP, with a chance to raise a rating in that group.</div>
        <div class="pick-grid">${Object.keys(G).map(g => `<button class="btn pick" data-pick="${esc(g)}" style="--gc:${GCOL[g] || '#9d97c9'}">${ico(GICON[g] || G[g][0])}<span>${esc(g)}<small>${G[g].map(k => SHORT[k] || k).join(' · ')}</small></span><b>${gavg(g)}</b></button>`).join('')}</div>` })
      .then(g => {
        if (!g) return;
        const before = Object.assign({}, attrsOf(p)), a0 = archSnap(p), r = sim('train', state, g) || { ok: false, reason: 'Training unavailable' };
        if (!r.ok) { toast(r.reason || 'Cannot train now', 'bad'); return; }
        if (typeof after === 'function') { try { after(r); } catch (e) { console.warn(e); } }
        save(); refreshHub();
        const up = AK().some(k => av(p, k) > (before[k] || 0));
        if (up) { Snd.play('perfect'); flash('#2ec4b6'); scene('setPose', 'celebrate'); setTimeout(() => scene('setPose', 'idle'), 1600); }
        else Snd.play('coin');
        toast((r.text || 'Good session') + (r.xp && !/XP/.test(r.text || '') ? `  +${r.xp} XP` : ''), up ? 'good' : '');
        archCheck(a0); nickCheck(r);
      });
  }
  // v47 the workout scene (actscene.js) runs the session itself: g = the group, q = how well it went (0..1)
  function trainRun(g, q) {
    const p = state.player, before = Object.assign({}, attrsOf(p)), a0 = archSnap(p), r = sim('train', state, g, q) || { ok: false, reason: 'Training unavailable' };
    if (!r.ok) return r;
    r.up = AK().some(k => av(p, k) > (before[k] || 0));
    save();
    setTimeout(() => { try { archCheck(a0); nickCheck(r); } catch (e) {} }, 400);
    return r;
  }
  // contract v7: you just earned a nickname
  function nickCheck(r) {
    if (!r || !r.nickname) return;
    setTimeout(() => { bigText2('THEY CALL YOU', '“' + String(r.nickname).toUpperCase() + '”', 'gold', 2200); Snd.play('perfect'); flash('#ffd23f'); }, 2200);
  }
  // pop-up when YOUR archetype moves: new family, tier-up ("Grown into"), new hybrid, or a new potential
  function archCheck(b) {
    if (!b || !state || !state.player) return;
    const a = archOf(state.player), q = potOf(state.player);
    if (!a.name) return;
    const famChanged = a.fam && b.id ? a.fam !== b.id : a.name !== b.name;
    let big = null, msg = null, kind = 'good', cls = 'teal';
    if (famChanged) { big = a.name; msg = `New archetype: ${a.name}`; }
    else if (a.tier && b.tier && a.tier > b.tier) {
      if (a.tier === 3) { big = 'ELITE ' + a.name; msg = `Elite status: ${a.name}`; cls = 'gold'; }
      else { big = a.name; msg = `Grown into: ${a.name}`; }
    } else if (a.modifier && a.modifier !== b.modifier) { big = a.name; msg = `Hybrid unlocked: ${a.name}`; cls = 'gold'; }
    else if (a.name !== b.name) { msg = `Archetype: ${a.name}`; kind = ''; }
    else if (q && b.pot && q.name !== b.pot) { msg = `New potential: ${q.name}`; kind = ''; }
    if (!msg) return;
    setTimeout(() => {
      if (big) {
        const lab = famChanged ? 'NEW ARCHETYPE' : /^Grown/.test(msg) ? 'GROWN INTO' : /^Elite/.test(msg) ? 'TIER UP' : 'HYBRID UNLOCKED';
        bigText2(lab, big.toUpperCase() + '!', cls, 2000); Snd.play('perfect'); flash(cls === 'gold' ? '#ffd23f' : '#2ec4b6');
        scene('setPose', 'celebrate'); setTimeout(() => scene('setPose', 'idle'), 1800);
      }
      setTimeout(() => toast(msg, kind), big ? 1500 : 0);
      retrigger($('#arch-card', ui), 'lvlup');
    }, 450);
  }
  function doRest() {
    modal({ title: 'REST DAY?', body: 'You sit out the next game (your team plays without you). Energy +60.',
      buttons: [{ label: 'CANCEL', value: false }, { label: 'REST', value: true, cls: 'teal' }] })
      .then(ok => {
        if (!ok) return;
        const r = sim('restDay', state) || {}; save();
        Snd.play('coin');
        modal({ title: 'RESTED UP', body: r.text || 'You feel fresh.', buttons: [{ label: 'NICE', value: true, cls: 'gold' }] })
          .then(() => { if (sim('seasonOver', state)) goOffseason(); else refreshHub(); });
      });
  }
  // why a + button can't be used right now (null = go ahead and ask the sim)
  function upBlock(p, k) {
    const v = av(p, k), cap = capOf(p, k), TM = totalMax(), tot = totalOf(attrsOf(p));
    if (v >= cap || v >= 99) return built(p) ? `${ALAB(k)} is as high as your build goes (${cap})` : `${ALAB(k)} is at your body's max (${cap})`;
    if (TM && tot >= TM) return `Attribute limit reached (${tot}/${TM})`;
    const c = simQ('upgradeCost', p, k);
    if (c != null && p.skillPoints < c) return `Need ${c} skill point${c === 1 ? '' : 's'} (you have ${p.skillPoints})`;
    return null;
  }
  function doUpgrade(k) {
    const p = state.player, why = upBlock(p, k);
    if (why) { Snd.play('bad'); toast(why, 'bad'); retrigger($('#st-' + k, ui), 'err'); if (/limit/i.test(why)) retrigger($('#tot-row', ui), 'err'); return; }
    const o0 = Math.round(sim('ovr', p) || 0), a0 = archSnap(p), r = sim('upgrade', state, k) || { ok: false };
    if (!r.ok) { Snd.play('bad'); toast(r.reason || 'Not enough skill points', 'bad'); retrigger($('#st-' + k, ui), 'err'); if (/limit/i.test(r.reason || '')) retrigger($('#tot-row', ui), 'err'); return; }
    save(); Snd.play('coin'); renderTab(true);
    const row = $('#st-' + k, ui); retrigger(row, 'lvlup');
    const ob = $('.ovr b', ui), o1 = Math.round(sim('ovr', p) || 0);
    if (ob) { ob.textContent = o0; if (o1 > o0) { countUp(ob, o1, 500, o0); retrigger($('.ovr', ui), 'bump'); flash('#ffd23f'); } else ob.textContent = o1; }
    archCheck(a0); nickCheck(r);
  }
  function doBuy(id) {
    const c0 = myCash(), r = sim('buy', state, id) || { ok: false };
    if (!r.ok) { Snd.play('bad'); toast(r.reason || 'Cannot buy that', 'bad'); return; }
    save(); Snd.play('coin'); refreshHub(c0); toast(r.text || 'Purchased!', 'good');
    scene('update', sceneOpts());
  }
  // v49 (Shine: open the game offline): the home screen app keeps its own storage, so a career moves over as a code.
  // MOVE CAREER copies the whole save; LOAD CAREER on the other app's title screen pastes it in.
  function moveOut() {
    let raw = null;
    try { raw = HR.Saves.getItem(Sim().SAVE_KEY || 'hardwood-rise-v3'); } catch (e) { raw = null; }
    if (!raw) { toast('No saved career to move', 'bad'); return; }
    const box = () => modal({ title: 'CAREER CODE', html: `<div class="m-body">Copy all of this, then open the other app and tap LOAD CAREER on its title screen.</div>
      <textarea id="mv-out" readonly class="mv-ta out">${esc(raw)}</textarea>`, buttons: [{ label: 'DONE', value: true, cls: 'gold' }] });
    try {
      navigator.clipboard.writeText(raw).then(() => modal({ title: 'CAREER COPIED', body: 'Open the Hardwood Rivals app on your home screen, tap LOAD CAREER on the title screen, and paste.' }), box);
    } catch (e) { box(); }
  }
  function moveIn() {
    modal({ title: 'LOAD CAREER', html: `<div class="m-body">Paste the career code from MOVE CAREER (in the other app: the PLAYER tab, CAREER page, all the way down).</div>
      <textarea id="mv-in" class="mv-ta" autocomplete="off" spellcheck="false"></textarea>`,
      buttons: [{ label: 'CANCEL', value: false, cls: 'teal' }, { label: 'LOAD', value: true, cls: 'gold' }] })
      .then(async ok => {
        const el = document.getElementById('mv-in'), txt = el ? el.value.trim() : '';
        if (!ok || !txt) return;
        let st = null; try { st = JSON.parse(txt); } catch (e) { st = null; }
        if (!st || st.version !== 3 || st.commish || !st.player?.attrs || !st.league?.teams || !st.schedule) { Snd.play('bad'); toast('That code is not a full career. Copy it again.', 'bad'); return; }
        try { HR.Saves.setItem(Sim().SAVE_KEY, txt); if (!await HR.Saves.flush()) return; } catch (e) { toast('Could not save on this phone', 'bad'); return; }
        try { state = Sim().load(); } catch (e) { state = null; }
        if (!state) { toast('That career could not be opened', 'bad'); return; }
        draft = null; Snd.play('coin'); toast('Career loaded!', 'good'); goHub('today');
      });
  }
  function doReset() {
    modal({ title: 'RESET CAREER?', cls: 'danger', body: 'This deletes your player and every season. It cannot be undone.',
      buttons: [{ label: 'CANCEL', value: false, cls: 'teal' }, { label: 'DELETE', value: true, cls: 'danger' }] })
      .then(ok => { if (!ok) return; try { sim('reset'); } catch (e) { /* ignore */ } state = null; offCache = null; draft = null; goTitle(); });
  }

  // ------------------------------------------------------------------ GAME
  function startGame() {
    let s = null;
    try { s = sim('startGame', state); } catch (e) { console.warn(e); s = null; }
    if (!s) { Snd.play('bad'); toast(state.player.energy < 25 ? 'Too tired! Rest up first.' : 'No game available', 'bad'); return; }
    G = { s, speed: store.get('hr_speed') === '2' ? 2 : 1, skip: false, ended: false, paused: false, feed: [], lv0: (sim('level', state) || {}).level, sp0: state.player.skillPoints, a0: archSnap(state.player) };
    G.skipP = new Promise(r => { G.skipR = r; });
    setMode('game');
    const o = { look: state.player.look, kit: myKit(), oppKit: kitOf(s.opp), team: s.my, opp: s.opp, host: s.home ? undefined : s.opp };   // v98 on the road it's their floor, the one you walked in on
    if (s.lineups && Array.isArray(s.lineups.us) && Array.isArray(s.lineups.them)) o.lineups = s.lineups;
    scene('setCamMode', camMode());
    scene('onCue', (type, c) => onCourtCue(G, type, c));
    scene('setScene', 'arena', o);
    const g = G, tip = () => {
      if (canLive(s) && startLive(g)) { Snd.play('whistle'); return; }
      renderGame(); Snd.play('whistle');
      bigText('TIP OFF!', 'gold', 1200);
      runGame(g);
    };
    if (pregameOn(g)) pregame(g, tip); else tip();
  }
  // v95 (Shine): before a career game you walk in from the parking lot, get dressed, run out, get shots up and hear your
  // number called (pregame.js). It only looks at the game that is about to start, so nothing in it changes the result
  const pgSet = () => store.get('hr_pregame') !== '0';
  const pregameOn = g => !!(window.HR.Pregame && pgSet() && !dbgFast && careerG(g) && canLive(g.s));
  let pgBusy = false;
  function pregame(g, done, extra) {
    if (pgBusy) return; pgBusy = true;
    const s = g.s, p = state.player, side = id => (simQ('teamRoster', state, id) || []).filter(x => x && x.look).slice().sort((a, b) => (b.ovr || 0) - (a.ovr || 0)).map(x => ({ id: x.id, name: x.name, number: x.number, pos: x.pos || x.position, look: x.look }));
    const lu = s.lineups || {}, nx = simQ('nextGame', state) || {};
    const end = r => { if (!pgBusy) return; pgBusy = false; if (r !== 'ok') console.warn('pregame', r); scene('sleep', false); if (G === g && !g.ended) done(); };
    $$('.modal-bg', app).forEach(m => m.remove()); ui.innerHTML = ''; scene('sleep', true); music(null);
    try {
      window.HR.Pregame.run(Object.assign({ app, Snd, my: s.my, opp: s.opp, home: !!s.home, playoff: !!s.playoff, label: s.playoff ? String(s.label || 'Playoffs') : 'Game ' + (nx.week || 1), seed: nx.week || 1,
        me: { id: 'me', look: p.look, name: p.name, number: p.number, pos: p.position, fame: p.fame }, us: (lu.us || []).map(x => x.isMe ? Object.assign({}, x, { id: 'me', number: p.number, pos: p.position, look: p.look }) : x),
        roster: side(s.my.id).filter(x => x.id !== 'me' && x.id !== p.id), themRoster: side(s.opp.id), kit: myKit(), oppKit: kitOf(s.opp), court: warmCourt(g) }, extra || {})).then(end, end);
    } catch (e) { console.warn('HR.Pregame', e); end('ok'); }
  }
  // ------------------------------------------------------------------ v98 (Shine): THE SHOOTAROUND IS THE GAME
  // "when i go from the tunnel to the court when im shooting around the camera should just pan and become the regular
  // gameplay but as a shoot around ... the same as like a game or practice but shooting around with your team". The pregame
  // (pregame.js) runs you out of the tunnel and hands over here: tonight's own floor, HR.Match's shootaround mode
  // (cfg.warm), the MyCareer controls and shot meter, everybody in warm-ups. The camera starts exactly where the
  // pregame's was, over your shoulder, and swings round into its usual place behind you. SKIP, TIP-OFF or a minute later
  // the pregame has the screen again and the uniforms are back on.
  const WARM_T = 60;
  function warmCourt(g) {
    let w = null, back = null, ready = false;
    const dress = () => {
      if (ready) return; ready = true;
      try { scene('outfits', (look, side, n) => HR.Pregame.shirt(look, side === 'us' ? g.s.my : g.s.opp, n)); } catch (e) { console.warn('shootaround', e); }
    };
    return {
      prep() { dress(); scene('sleep', false); setTimeout(() => { if (!w && G === g) scene('sleep', true); }, 120); },   // the arena draws itself once while the screen is dark, so it's ready
      go(at, done) {
        if (G !== g || g.ended) return false;
        dress(); back = done;
        w = G = { s: g.s, warm: { T: WARM_T, from: at ? { x: at.x, z: at.z, v: at.v } : null }, speed: 1, ended: false, paused: false, feed: [], done: how => { if (back) { const f = back; back = null; f(how); } } };
        w.skipP = new Promise(r => { w.skipR = r; });
        streetCSS(); pracCSS(); warmCSS(); scene('sleep', false);
        if (!startLive(w)) { G = g; w = null; return false; }
        if (at) { scene('cine', Object.assign({ k: 30, snap: true, near: 0, run: true }, at.cam)); const w_ = w; setTimeout(() => { if (G === w_ && !w_.ended) scene('cine', null); }, 380); }
        return true;
      },
      stop() {
        if (w) { w.ended = true; cancelAnimationFrame(w.raf); clearTimeout(w.cueT); if (G === w) G = g; w = null; scene('stopMatch'); scene('cine', null); $$('.bigtxt, .catch', app).forEach(e => e.remove()); ui.innerHTML = ''; }
        if (ready) { ready = false; scene('outfits', null); }
        scene('sleep', true);
      }
    };
  }
  function warmDone(g, how) {
    if (g.ended) return; if (g.dp && g.dp.down) dzUp(null);
    g.ended = true; cancelAnimationFrame(g.raf); closeLiveMeter(g); try { shUp(null); } catch (e) { /* no thumb down */ }
    g.done(how);
  }
  function warmCSS() {
    if (document.getElementById('wu-css')) return;
    const c = document.createElement('style'); c.id = 'wu-css';
    c.textContent = [
      '.sb.warm{display:flex;align-items:center;gap:10px;grid-template-columns:none;padding-left:12px;padding-right:12px}.sb.warm .wu-n{flex:1 1 auto;min-width:0}.sb.warm .wu-n b{display:block;font:10px/1.3 var(--hd);color:#fff}.sb.warm .wu-n span{display:block;font:13px/1.3 var(--bd);color:#ffd23f;margin-top:3px;white-space:nowrap}.sb.warm .wu-t{font:14px/1 var(--hd);color:#ffd23f}.sb.warm .wu-t.low{color:#ff5a4e}',
      '.wu-go{position:absolute;right:calc(8px + var(--sar,0px));top:calc(var(--sat,0px) + 62px);z-index:6;display:flex;flex-direction:column;gap:6px;align-items:flex-end}.wu-go button{font:700 10px "Press Start 2P",monospace;color:#fff;background:#0a0b12cc;border:2px solid #ffffff55;border-radius:9px;padding:10px 11px;touch-action:manipulation}.wu-go button.g{border-color:#ffd23f;color:#ffd23f}.wu-go button:active{transform:scale(.95)}'
    ].join('\n');
    document.head.appendChild(c);
  }
  function renderWarm(g) {
    show(`<div class="sb live mc warm"><div class="wu-n"><b>SHOOTAROUND</b><span id="wu-c">0 FOR 0</span></div><b class="wu-t" id="wu-t">1:00</b><div class="shotclk off" id="shotclk"></div></div>
      <button class="mc-pz" data-act="pause" aria-label="Pause"><i></i><i></i></button>
      <div class="wu-go"><button data-act="warmOut" data-arg="next">SKIP</button><button class="g" data-act="warmOut" data-arg="tip">TIP-OFF</button></div>
      <div class="bhc" id="bhc" style="display:none"></div><div class="pflash" id="pflash"></div><div class="cue" id="cue"></div><div class="smeter" id="smeter"></div>
      <div class="mc-feed" id="feed"></div><div class="mc-bub" id="mc-bub"></div><div class="mc-gd" id="mc-gd"></div>
      <div class="gpanel live mc handling" id="gpl"><div class="dz" id="dz">
        <div class="dz-l"><div class="dz-mv" id="dz-mv"></div>
          <div class="dcirc stick" id="dcirc"><canvas id="dz-tr" width="200" height="200"></canvas><i class="dc-mid"></i><i class="dc-knob" id="dc-knob"></i><b class="dc-a u">MOVE</b><b class="dc-a l"></b><b class="dc-a r"></b><b class="dc-a d"></b></div>
          <div class="dz-tip" id="dz-tip"></div></div>
        <div class="dz-r mc-r" id="dz-r"></div></div></div>
      <div class="sheet" id="sheet"></div>`, 'game mcg');
    g.dzMode = 'stick'; g.dzKey = null; g.tgL = '';
  }
  function warmHud(g) {
    const W = g.M.warm, c = $('#wu-c', ui), t = $('#wu-t', ui); if (!W || !c || !t) return;
    const a = `${W.made} FOR ${W.shots}`, s = Math.max(0, Math.ceil(W.left)), b = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    if (c.textContent !== a) c.textContent = a; if (t.textContent !== b) { t.textContent = b; t.classList.toggle('low', s <= 5); }
  }
  function warmEvent(g, t, o) {
    if (t === 'warmend') { Snd.play('buzzer'); bigText('TIME', 'gold result', 900); setTimeout(() => { if (G === g) warmDone(g, 'next'); }, 700); return; }
    if (t === 'score') {
      Snd.play('swish'); if (o.me) bigText(o.kind === 'dunk' ? 'SLAM!' : o.streak >= 3 ? o.streak + ' IN A ROW!' : o.three ? 'SPLASH!' : 'BUCKET!', 'gold result', 900);
      if (o.me && (o.kind === 'dunk' || o.three)) scene('crowd', { burst: 0.35 }); return;
    }
    if (t === 'miss') { Snd.play('tap'); return; }
    if (t === 'call4ball' || t === 'covered') return;
    mcEvent(g, t, o);
  }
  function warmPause(g) {
    if (g.paused) return;
    g.paused = true; scene('pauseMatch', true); shUp(null); closeLiveMeter(g); if (g.dp && g.dp.down) dzUp(null);
    const open = () => modal({ title: 'PAUSED', cls: 'mc-pause', body: 'Shootaround. None of it counts.', cancel: false,
      buttons: [{ label: 'RESUME', value: 'r', cls: 'teal' }, { label: 'CAMERA: ' + (camMode() === 'behind' ? 'BEHIND' : 'SIDELINE'), value: 'cam' }, { label: 'SOUND: ' + (Snd.muted ? 'OFF' : 'ON'), value: 'snd' }, { label: 'TO THE INTROS', value: 'next' }, { label: 'STRAIGHT TO TIP-OFF', value: 'tip', cls: 'coral' }] })
      .then(v => {
        if (G !== g || g.ended) return;
        if (v === 'cam') { ACT.cam(); open(); return; } if (v === 'snd') { ACT.mute(); open(); return; }
        if (v === 'next' || v === 'tip') { warmDone(g, v); return; }
        g.paused = false; g.lastT = performance.now(); scene('pauseMatch', false);
      });
    open();
  }
  // ------------------------------------------------------------------ v11 LIVE GAME (Shine: no sim, a real game)
  // Jump ball, running game clock, 24-second shot clock, every possession played out on the floor. You control your
  // player (shoot / drive / dribble moves / pass on the ball, call for it off the ball, steal / contest on defence);
  // the coaching AI runs everybody else. The finished game is written back into the session (same save format).
  const QLENS = [2, 3, 5, 8, 12];
  const qlenMin = () => { const v = +store.get('hr_qlen'); return QLENS.indexOf(v) >= 0 ? v : 3; };
  // v85 (Shine): the season settings. A career game goes by st.rules (quarter length, moments or full game) once they're set
  const careerG = g => !!(g && !g.exh && !g.tut && !g.street && !g.allstar && !g.attend && !g.prac && !g.warm && state && !isCm());
  const rulesOf = () => (state && simQ('rules', state)) || null;
  const gameQ = g => { const r = careerG(g) && rulesOf(); return r ? r.qlen : qlenMin(); };
  const momentsOn = g => { const r = careerG(g) && rulesOf(); return !!(r && r.play === 'moments' && window.HR.Moments && window.HR.Scene && HR.Scene.simView); };
  function canLive(s) {
    const S = window.HR.Scene, M = window.HR.Match;
    return !!(S && S.startMatch && M && s && !s.sat && s.lu && Array.isArray(s.lu.us) && s.lu.us.length >= 5 && Array.isArray(s.lu.them) && s.lu.them.length >= 5 && s.lu.us.some(p => p && p.isMe));
  }
  function startLive(g) {
    const s = g.s;
    let M = null;
    try {
      g.mom = momentsOn(g);   // v85 play by moments: the game sims and calls you in
      g.mc = g.mom ? true : g.allstar ? !!g.mine : !g.exh && !g.tut && store.get('hr_mc') !== '0';   // v50 (Shine): MyCareer play, unless the classic sim view was picked (v54: the park 1v1 too; v65: you in the All-Star Game)
      if (g.warm) { g.mom = false; g.mc = true; }   // v98 the shootaround
      if (g.prac) g.mc = true;   // v77 practice is always the MyCareer controls
      M = new HR.Match({ us: s.lu.us, them: s.lu.them, plans: s.gplan || {}, coach: HR.Coach, qlen: gameQ(g) * 60, playoff: !!s.playoff, moments: !!g.mom, street: g.street ? { to: g.street.to, prac: g.street.prac, first: g.street.only, only: g.street.only } : undefined, mc: g.mc, warm: g.warm || undefined, onEvent: (t, o) => liveEvent(g, t, o),
        allstar: !!g.allstar, bench: g.allstar ? s.bench : undefined,
        rot: g.allstar || g.exh || g.tut || g.street || g.prac || g.warm ? undefined : s.liveRot });   // v89 line changes: the backups play their minutes
    } catch (e) { console.warn('HR.Match', e); return false; }
    if (g.tut && g.tut.prep) g.tut.prep(M);   // v18: the tutorial flashback puts the game where the memory starts
    if (!scene('startMatch', M)) return false;
    g.live = true; g.M = M; g.dbgAuto = false;
    g.spd = 1; g.slow = 0; g.lastT = performance.now(); g.dp = { down: false, id: null, x: 0, y: 0, trail: [] }; g.sh = { down: false, id: null, b: null };
    if (!g.exh) g.speed = 1;   // v13: career games run at real time when you're in the play and at SIM speed when you aren't
    document.body.classList.toggle('mc-on', !!g.mc);
    document.body.classList.toggle('exh-on', !!(g.exh && !g.attend && !g.mc));   // v58.2 (Shine): the exhibition court fills the screen too
    scene('setMatchSpeed', g.exh ? g.speed : 1); scene('setSimView', 0);
    if (g.mom) momStart(g); else renderLive(g);
    const loop = () => { if (G !== g || g.ended) return; if (g.mom) momTick(g); else liveTick(g); courtSound(g); g.raf = requestAnimationFrame(loop); };
    g.raf = requestAnimationFrame(loop);
    return true;
  }
  const mmss = t => { t = Math.max(0, t); if (t < 60) return (Math.ceil(t * 10) / 10).toFixed(1); const c = Math.ceil(t); return Math.floor(c / 60) + ':' + String(c % 60).padStart(2, '0'); };
  function renderLive(g) {
    if (g.warm) { renderWarm(g); return; }
    if (g.street) { renderStreet(g); return; }
    if (g.mc) { renderMC(g); return; }
    const s = g.s, my = s.my, op = s.opp, p = (state && state.player) || {}, lu = s.lineups || {};
    const ab = t => `<span class="sb-abbr" style="background:${t.primary};color:${onColor(t.primary)}">${esc(t.abbr)}</span>`;
    show(`<div class="sb live"><div class="sb-side">${ab(my)}<b class="sb-score" id="sc-us">0</b><i class="poss" id="po-us"></i></div>
        <div class="sb-mid"><b id="sb-q">Q1</b><span id="sb-clock">${mmss(g.M.clock)}</span></div>
        <div class="sb-side r"><i class="poss" id="po-them"></i><b class="sb-score" id="sc-them">0</b>${ab(op)}</div>
        <div class="shotclk" id="shotclk">24</div></div>
      ${lu.us && lu.them && !g.tut ? `<div class="lineups" id="lineups"><div class="lu-h">STARTING FIVES</div>${starters(lu.us, my)}${starters(lu.them, op)}</div>` : ''}
      <div class="bhc" id="bhc"></div>
      <div class="pflash" id="pflash"></div>
      <div class="cue" id="cue"></div>
      <div class="smeter" id="smeter"></div>
      <div class="gpanel live${g.tut ? ' tut' : ''}" id="gpl">
        <div class="feed" id="feed"><div class="fl q">${esc(s.home ? `${my.abbr} host the ${op.city} ${op.name}` : `${my.abbr} visit the ${op.city} ${op.name}`)}</div></div>
        <div class="pad" id="pad"></div>
        ${g.exh ? '' : `<div class="dz" id="dz">
          <div class="dz-l"><div class="dz-mv" id="dz-mv"></div>
            <div class="dcirc" id="dcirc"><canvas id="dz-tr" width="200" height="200"></canvas><i class="dc-mid"></i><i class="dc-knob" id="dc-knob"></i>
              <b class="dc-a u">DRIVE</b><b class="dc-a l"></b><b class="dc-a r"></b><b class="dc-a d"></b></div>
            <div class="dz-tip" id="dz-tip"></div></div>
          <div class="dz-r" id="dz-r"></div></div>`}
        ${g.tut ? '' : g.exh ? `<div class="exh-tag">${g.allstar ? 'ALL-STAR GAME' : 'EXHIBITION'} · ${esc(my.abbr)} VS ${esc(op.abbr)}</div>` : `<div class="myline"><img class="pf" src="${portraitURL(p.look, myKit())}" alt=""><div class="ml-grid" id="ml"></div></div>`}
        <div class="gctl">
          ${g.exh ? '<button class="btn sm" data-act="exhDone">EXIT</button>' : ''}
          <button class="btn sm ${g.exh ? (g.speed === 2 ? 'gold' : '') : ''}" data-act="speed" id="b-speed">${g.exh ? g.speed + 'X' : 'SIM ' + simX() + 'X'}</button>
          <button class="btn sm ${camMode() === 'behind' ? 'teal' : ''}" data-act="cam" id="b-cam" aria-label="Camera">CAM</button>
          <button class="btn sm" data-act="qlen" id="b-qlen" aria-label="Quarter length">${gameQ(g)}M Q</button>
          <button class="btn sm ibtn" data-act="mute" aria-label="Sound">${glyph(Snd.muted ? 'mute' : 'sound')}</button>
          <button class="btn sm grow" data-act="pause" id="b-pause">PAUSE</button>
          <button class="btn sm ibtn coral" data-act="skip" id="b-simend" aria-label="Sim to end" title="Sim to end">${glyph('skip')}</button>
        </div>
      </div>
      <div class="sheet" id="sheet"></div>`, 'game');
    if (!g.exh && !g.tut) setLine(g.M.me ? g.M.me.line : s.myLine);
    setTimeout(() => { const l = $('#lineups', ui); if (l) l.classList.add('out'); }, dbgFast ? 0 : 3000);
  }

  // ------------------------------------------------------------------ v50 (Shine): MY CAREER PLAY
  // "revamp the offence, keep the dribbling mechanic with the animations and make the court bigger ... completely change the
  // defence ... more fun and something players can play without simming, like 2K MyCareer". The court fills the screen and
  // the controls sit on it. The grey circle is the dribble circle when the ball is yours (exactly as before) and a stick
  // when it isn't: run to get open, guard your man. Buttons on the right change with the play (SHOOT / PASS / SCREEN with
  // the ball, CALL / SCREEN / CUT off it, BLOCK / STEAL on defence). Teammates get a bubble over their heads you tap to
  // pass. The teammate grade and the ON FIRE meter sit under the score; the game never fast-forwards.
  function renderMC(g) {
    const s = g.s, my = s.my, op = s.opp, lu = s.lineups || {};
    const ab = t => `<span class="sb-abbr" style="background:${t.primary};color:${onColor(t.primary)}">${esc(t.abbr)}</span>`;
    show(`<div class="sb live mc"><div class="sb-side">${ab(my)}<b class="sb-score" id="sc-us">0</b><i class="poss" id="po-us"></i></div>
        <div class="sb-mid"><b id="sb-q">Q1</b><span id="sb-clock">${mmss(g.M.clock)}</span></div>
        <div class="sb-side r"><i class="poss" id="po-them"></i><b class="sb-score" id="sc-them">0</b>${ab(op)}</div>
        <div class="shotclk" id="shotclk">24</div></div>
      <button class="mc-pz" data-act="pause" aria-label="Pause"><i></i><i></i></button>
      ${g.mom && g.mo ? `<div class="mo-obj"><b>${esc(g.mo.tag)}</b><button data-act="momBack">BACK TO SIM</button></div>` : ''}
      <div class="mc-tg${g.mom ? ' nog' : ''}" id="mc-tg" style="--gc:${gradeColor('C+')}"><small>TEAMMATE GRADE</small><b id="tg-l">C+</b><span class="mc-fb" id="mc-fb"><i id="mc-ff"></i><em>ON FIRE</em></span></div>
      <div class="mc-pops" id="mc-pops"></div>
      <div class="mc-line" id="ml"></div>
      ${lu.us && lu.them && !g.mom ? `<div class="lineups" id="lineups"><div class="lu-h">STARTING FIVES</div>${starters(lu.us, my)}${starters(lu.them, op)}</div>` : ''}
      <div class="bhc" id="bhc"></div>
      <div class="pflash" id="pflash"></div>
      <div class="cue" id="cue"></div>
      <div class="smeter" id="smeter"></div>
      <div class="mc-feed" id="feed"></div>
      <div class="mc-bub" id="mc-bub"></div><div class="mc-gd" id="mc-gd"></div>
      <div class="gpanel live mc handling" id="gpl">
        <div class="dz" id="dz">
          <div class="dz-l"><div class="dz-mv" id="dz-mv"></div>
            <div class="dcirc stick" id="dcirc"><canvas id="dz-tr" width="200" height="200"></canvas><i class="dc-mid"></i><i class="dc-knob" id="dc-knob"></i>
              <b class="dc-a u">DRIVE</b><b class="dc-a l"></b><b class="dc-a r"></b><b class="dc-a d"></b></div>
            <div class="dz-tip" id="dz-tip"></div></div>
          <div class="dz-r mc-r" id="dz-r"></div></div>
      </div>
      <div class="sheet" id="sheet"></div>`, 'game mcg');
    g.dzMode = 'stick'; g.dzKey = null; g.tgL = 'C+';
    setLine(g.M.me ? g.M.me.line : s.myLine);
    setTimeout(() => { const l = $('#lineups', ui); if (l) l.classList.add('out'); }, dbgFast ? 0 : 3000);
  }
  // the buttons on the right, for what's happening now
  function mcSide(g, st) {
    const M = g.M, me = M.me;
    if (st === 'ball' && me && me.postUp) return 'ballp';   // v55 in the post the buttons change
    if (st === 'ball' || st === 'drive') return st;
    if (st === 'off' && M.incoming && M.incoming()) return 'catch';   // v67 the pass is on its way: SHOOT is up already
    if (st === 'off' || st === 'def') return st;
    if (M.ball.holder === me) return me && me.postUp ? 'ballp' : 'ball';
    return M.off && me && M.off.team !== me.team ? 'def' : 'off';
  }
  function mcBtns(g, side) {
    const b = (arg, label, cls, small) => `<button class="mcb ${cls}" data-mc="${arg}"><b>${label}</b>${small ? `<small>${small}</small>` : ''}</button>`;
    // v55 the moves: POST UP, SPIN, BEHIND THE BACK. Pull the circle back while you shoot for a fadeaway
    const shoot = side === 'ballp' ? `<button class="mcb main gold" data-act="lv" data-arg="shoot"><b>HOOK</b><small>PULL BACK = FADE</small></button>`
      : `<button class="mcb main gold" data-act="lv" data-arg="shoot"><b>${side === 'drive' ? 'FINISH' : 'SHOOT'}</b><small>${side === 'drive' ? 'HOLD · LET GO' : 'PULL BACK = FADE'}</small></button>`;
    // v55.1 (Shine): no SPIN button: draw a circle inside the dribble circle to spin, in the post too
    const moves = side === 'ballp' ? `${b('post', 'FACE UP', 'xs xp on')}`
      : `${b('post', 'POST UP', 'xs xp')}${b('btb', 'BEHIND BACK', 'xs xs2')}`;
    if (side === 'catch') return `<button class="mcb main gold" data-act="lv" data-arg="shoot"><b>SHOOT</b><small>ON THE CATCH</small></button>`;   // v67
    if (g.prac && g.street.prac.mode === 'spot') return side === 'ball' ? `<button class="mcb main gold" data-act="lv" data-arg="shoot"><b>SHOOT</b><small>HOLD · LET GO</small></button>` : '';
    if (g.warm) {   // v98 the shootaround: your shot, your moves, and the man you want to throw it to
      if (side === 'ball' || side === 'drive' || side === 'ballp') return `${shoot}${b('pass', 'PASS', 'sec teal', 'HE SHOOTS IT')}${moves}`;
      return `${b('call', 'CALL', 'main teal', 'BALL!')}`;
    }
    if (g.street) {   // v54 one on one: nobody to pass to or screen for
      if (side === 'ball' || side === 'drive' || side === 'ballp') return shoot + moves;
      if (side === 'def') return `${b('block', 'BLOCK', 'main coral', 'HANDS UP')}${b('steal', 'STEAL', 'sec', 'BALL SIDE')}`;
      return '';
    }
    if (side === 'ball' || side === 'drive' || side === 'ballp') return `${shoot}
      ${b('pass', side === 'drive' ? 'KICK' : 'PASS', 'sec teal', 'OPEN MAN')}${side === 'ballp' ? '' : b('callscreen', 'SCREEN', 'xs xs1')}${moves}`;
    if (side === 'def') return `${b('block', 'BLOCK', 'main coral', 'HANDS UP')}${b('steal', 'STEAL', 'sec', 'BALL SIDE')}`;
    return `${b('call', 'CALL', 'main teal', "I'M OPEN")}${b('screen', 'SCREEN', 'sec', 'SET ONE')}${b('cut', 'CUT', 'sm', 'TO THE RIM')}`;
  }
  // the circle: a dribble circle when the ball is yours, a stick when it isn't
  function mcSend(g, kind) {
    const M = g.M, dp = g.dp, B = scene('camBasis') || null;
    if (g.dzMode === 'pad') { if (kind === 'up') M.pad('up'); else M.pad(kind, dp.x, dp.y, B); return; }
    if (kind === 'up') { M.stick('up'); return; }
    M.stick(kind, dp.x, dp.y, B);
  }
  function mcTick(g, st, hasB) {
    const M = g.M, me = M.me, dp = g.dp, V = M.mcView ? M.mcView() : null;
    // the circle hands the finger over when the ball arrives or leaves
    const mode = hasB || (st === 'shot' && !!(g.sh && g.sh.down)) || M._ctl(me) ? 'pad' : 'stick';
    if (g.dzMode !== mode) {
      const was = g.dzMode; g.dzMode = mode;
      const c = $('#dcirc', ui); if (c) c.classList.toggle('stick', mode === 'stick');
      if (dp.down) {
        if (was === 'stick') M.stick('up'); else M.pad('up');
        if (mode === 'pad') {   // caught it on the move: inside the circle it's your handle, outside it you're already going
          const r = Math.hypot(dp.x, dp.y), B = scene('camBasis') || null;
          if (r > 0.98) { M.pad('down', dp.x * 0.9 / r, dp.y * 0.9 / r, B); M.pad('move', dp.x, dp.y, B); }
          else M.pad('down', dp.x, dp.y, B);
        } else M.stick('down', dp.x, dp.y, scene('camBasis') || null);
      }
    }
    if (dp.down) mcSend(g, 'move');   // keeps the camera basis fresh
    // the buttons
    const busy = st === 'shot' || st === 'ft' || !!(g.sh && g.sh.down);
    const side = busy && g.dzKey ? g.dzKey : mcSide(g, st);
    if (g.dzKey !== side) { g.dzKey = side; const r = $('#dz-r', ui); if (r) r.innerHTML = mcBtns(g, side); }
    const live = M.phase === 'live' && st !== 'sim' && st !== 'none';
    const pl = $('#gpl', ui); if (pl && pl.classList.contains('idle') === live) pl.classList.toggle('idle', !live);
    const sb = $('[data-mc="steal"]', ui); if (sb) sb.classList.toggle('hot', !!(V && V.exposed > 0.7));
    // the circle on screen. v68 with nobody guarding you it's the stick, ball or no ball; guarded, it's the dribble circle
    const PS = mode === 'pad' && M.padState ? M.padState() : null, free = !!(PS && PS.free);
    const dc = $('#dcirc', ui), stk = mode === 'stick' || free;
    if (dc && dc.classList.contains('stick') !== stk) { dc.classList.toggle('stick', stk); if (g.wasFree && !stk) retrigger(dc, 'gdon'); }
    g.wasFree = free; mcGuard(g);
    if (mode === 'pad' && !free) dzDraw(g, st);
    else {
      const c = $('#dcirc', ui), kn = $('#dc-knob', ui);
      if (c && kn) {
        const R = c.clientWidth / 2 || 70; let x = dp.down ? dp.x : 0, y = dp.down ? dp.y : 0; const r = Math.hypot(x, y);
        if (r > 1) { x /= r; y /= r; }
        kn.style.transform = `translate(${(x * R).toFixed(1)}px, ${(-y * R).toFixed(1)}px)`;
        c.classList.toggle('on', dp.down); c.classList.toggle('out', false); c.classList.toggle('edge', dp.down && r > 0.88); c.classList.toggle('lh', false);
        const cv = $('#dz-tr', ui), k = cv && cv.getContext('2d'); if (k && g.trailOn) { k.clearRect(0, 0, cv.width, cv.height); g.trailOn = false; }
        const mv = $('#dz-mv', ui), lab = dp.down && r > 0.88 ? 'SPRINT' : '';
        if (mv && mv.dataset.k !== lab) { mv.dataset.k = lab; mv.textContent = lab; mv.className = 'dz-mv' + (lab ? ' on drv' : ''); }
        const tip = $('#dz-tip', ui), n = +store.get('hr_mctip') || 0;
        const t = g.warm ? (g.M.warm.shots < 2 ? (side === 'off' ? 'MOVE TO A SPOT' : 'HOLD SHOOT, LET GO IN THE GREEN') : '') : g.prac ? (g.prac.res.length < 3 ? g.prac.d.key.toUpperCase() : '') : n < 8 ? (free ? 'OPEN: MOVE FREELY' : st === 'def' ? 'GUARD YOUR MAN · LET GO = AUTO-GUARD' : st === 'off' ? 'MOVE TO GET OPEN · EDGE = SPRINT' : '') : st === 'def' && (+store.get('hr_v56tip') || 0) < 6 ? 'NEW: STEAL GLOWS WHEN THE BALL IS ON YOUR SIDE' : '';
        if (tip && tip.textContent !== t) tip.textContent = t;
      }
    }
    if (mode === 'pad' && !free) g.trailOn = true;
    // grade and fire
    if (V) {
      const ff = $('#mc-ff', ui), fb = $('#mc-fb', ui);
      if (ff) { const w = (V.on ? 100 * V.left / 40 : 100 * V.fire).toFixed(1) + '%'; if (ff.style.width !== w) ff.style.width = w; }
      if (fb && fb.classList.contains('on') !== V.on) { fb.classList.toggle('on', V.on); const t = $('#mc-tg', ui); if (t) t.classList.toggle('fire', V.on); }
      if (V.letter !== g.tgL) mcGrade(g, V.letter);
    }
    mcBubbles(g, (st === 'ball' || st === 'drive' || (st === 'shot' && me.act && me.act.kind === 'jumper' && !me.act.rel)) && M.ball.holder === me);   // v134 he can still give it up on the way up
    // v54 the play: the arrow and the circle are on the floor (scene); the call says what your job is
    const PG = M.playGuide ? M.playGuide() : null, P = M.mc && M.mc.play;
    if (PG && P && g.pgAt !== P.at) { g.pgAt = P.at; mcCue(g, (PG.name ? String(PG.name).toUpperCase() + ' · ' : '') + (PG_JOB[PG.job] || 'YOUR SPOT'), false); }
  }
  // v68 under your feet while you're guarded: your name and what a shot is worth from here, right now
  function mcGuard(g) {
    const el = $('#mc-gd', ui), M = g.M; if (!el || !M.guardView) return;
    const V = M.guardView(), on = !!(V && V.d && !V.free);
    if (el.classList.contains('on') !== on) el.classList.toggle('on', on);
    if (!on) { g.gdT = 0; return; }
    const now = performance.now(), me = M.me, q = scene('project', me.x, 0, me.z);
    if (!g.boxes || now - g.boxes.t > 400) { const cv = $('#scene'); g.boxes = { t: now, ar: app.getBoundingClientRect(), cr: cv && cv.getBoundingClientRect() }; }
    const ar = g.boxes.ar, cr = g.boxes.cr; if (!q || !cr || !cr.width) return;
    if (now - (g.gdT || 0) > 180) {
      g.gdT = now; const n = String((state && state.player && state.player.name) || me.name || '').trim().split(/\s+/), t = (n.length > 1 ? n[0][0] + '. ' + n[n.length - 1] : n[0]).slice(0, 16) + ' ' + Math.round(V.p * 100) + '%';
      if (el.textContent !== t) el.textContent = t;
    }
    el.style.transform = `translate(${Math.round(clamp(cr.left - ar.left + q.x * cr.width, 70, ar.width - 70))}px, ${Math.round(cr.top - ar.top + q.y * cr.height + 16)}px) translateX(-50%)`;
  }
  const PG_JOB = { spot: 'GET TO YOUR SPOT', target: "IT'S FOR YOU · GET OPEN", cut: 'CUT TO THE RIM', screen: 'SET THE SCREEN', post: 'POST UP' };
  function mcGrade(g, L) {
    const up = TGO.indexOf(L) > TGO.indexOf(g.tgL); g.tgL = L;
    const t = $('#mc-tg', ui), b = $('#tg-l', ui); if (!t || !b) return;
    b.textContent = L; t.style.setProperty('--gc', gradeColor(L)); retrigger(t, up ? 'up' : 'dn');
    if (up) Snd.play('coin');
  }
  const TGO = ['D', 'C', 'C+', 'B', 'B+', 'A', 'A+'];
  // a bubble over each teammate's head while the ball is yours: tap it to pass to him
  function mcBubbles(g, on) {
    const box = $('#mc-bub', ui); if (!box || g.street) return;
    if (!on) { if (box.childElementCount) box.innerHTML = ''; return; }
    const M = g.M, me = M.me, T = M.teams[me.team], tgs = M.passTargets(), best = M.bestPass(), read = M.readMan ? M.readMan() : -1;   // read (v116): the man your player's IQ sees coming open right now
    if (!box.childElementCount) box.innerHTML = tgs.map(t => `<button class="mcbub" data-bub="${t.i}"><b>${esc(t.pos || '')}</b><small>${esc(String(t.name || '').slice(0, 9))}</small></button>`).join('');
    const now = performance.now();
    if (!g.boxes || now - g.boxes.t > 400) { const cv = $('#scene'); g.boxes = { t: now, ar: app.getBoundingClientRect(), cr: cv && cv.getBoundingClientRect() }; }   // v67 the page isn't measured every frame
    const ar = g.boxes.ar, cr = g.boxes.cr; if (!cr || !cr.width) return;
    tgs.forEach(t => {
      const p = T.p[t.i], el = $(`[data-bub="${t.i}"]`, box); if (!p || !el) return;
      const q = scene('project', p.x, p.h + 0.5 + (p.y || 0), p.z);
      if (!q || !t.call && (q.x < -0.05 || q.x > 1.05 || q.y < -0.05 || q.y > 1.05)) { el.style.visibility = 'hidden'; return; }   // v144 a man calling for it out of the picture: his bubble waits at the edge
      el.style.visibility = '';
      const x = clamp(cr.left - ar.left + q.x * cr.width, 24, ar.width - 24), y = clamp(cr.top - ar.top + q.y * cr.height, 96, ar.height - 40);
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      const cls = 'mcbub ' + (t.lane ? (t.open > 2.2 ? 'open' : t.open > 1.2 ? 'ok' : 'tight') : 'nolane') + (t.i === best ? ' best' : '') + (t.i === read ? ' read' : '') + (t.call ? ' call' : '');   // call (v144): he is calling for it
      if (el.className !== cls) el.className = cls;
    });
  }
  // the right-hand buttons and the bubbles go on pointerdown, so a thumb on the circle never blocks them (iPhone multitouch)
  function mcDown(e) {
    const g = G; if (!g || !g.mc || !g.live || g.ended || g.paused) return;
    const bub = e.target.closest && e.target.closest('[data-bub]');
    const btn = !bub && e.target.closest && e.target.closest('[data-mc]');
    if (!bub && !btn) return;
    e.preventDefault();
    const M = g.M;
    if (bub) { if (livePass(g, +bub.dataset.bub)) { Snd.play('tap'); retrigger(bub, 'hit'); } return; }
    const a = btn.dataset.mc;
    let ok = false;
    if (a === 'pass') { const i = M.bestPass(); ok = i >= 0 && livePass(g, i); }
    else ok = M.command(a);
    retrigger(btn, ok ? 'hit' : 'no');
    if (!ok && a === 'post' && M.me && M.ball.holder === M.me) mcCue(g, 'GET CLOSER TO POST UP', true);
    if (ok) { Snd.play('tap'); if (a === 'call') { g.callAt = performance.now(); mcCue(g, 'CALLING FOR IT', false); } else if (a === 'cut') mcCue(g, 'CUTTING', false); }
    if (a === 'steal' && !g.v56Used) { g.v56Used = true; store.set('hr_v56tip', String((+store.get('hr_v56tip') || 0) + 1)); }
    if (!g.mcUsed) { g.mcUsed = true; store.set('hr_mctip', String((+store.get('hr_mctip') || 0) + 1)); }
  }
  // v134 out of the dribble, or out of a jumpshot he is already up on: the meter goes away with the shot
  function livePass(g, i) {
    const up = g.M.userState() === 'shot', ok = g.M.command('pass', i);
    if (ok && up) { if (g.meter) closeLiveMeter(g); if (g.sh) { g.sh.down = false; if (g.sh.b) g.sh.b.classList.remove('held'); g.sh.b = null; } g.M.shotHold(false); }
    return ok;
  }
  function mcCue(g, text, def) {
    const el = $('#cue', ui); if (!el) return;
    el.textContent = text; el.className = 'cue on' + (def ? ' def' : ''); retrigger(el, 'pop');
    clearTimeout(g.cueT); g.cueT = setTimeout(() => { if (el.isConnected) el.classList.remove('on'); }, 1500);
  }
  // what the engine tells the MyCareer HUD
  function mcEvent(g, t, o) {
    if (t === 'tg') {
      const box = $('#mc-pops', ui);
      if (box) {
        const d = document.createElement('div'); d.className = 'tgp ' + (o.d > 0 ? 'up' : 'dn');
        d.textContent = (o.d > 0 ? '+ ' : '- ') + String(o.why || '').toUpperCase();
        box.insertBefore(d, box.firstChild);
        $$('.tgp', box).forEach((n, i) => { if (i > 2) n.remove(); });
        setTimeout(() => d.remove(), 2400);
      }
      return true;
    }
    if (t === 'fire') {
      if (o.on) { bigText('ON FIRE!', 'coral result fire', 1600); Snd.play('cheer'); flash('#ff7a1a'); scene('crowd', { burst: 1 }); }
      else mcCue(g, 'COOLED OFF', true);
      return true;
    }
    if (t === 'covered') { mcCue(g, o.lane ? "HE'S COVERED · GET OPEN" : 'NO LANE · GET OPEN', true); return true; }
    if (t === 'screencall') { mcCue(g, o.user ? 'SETTING THE SCREEN' : 'SCREEN COMING', false); return true; }
    if (t === 'focus') { if (o.on && o.fresh && /^(play|pass|kick|help|screen|roll|post)$/.test(o.why)) cue(g, o.why, false); return true; }
    if (t === 'call4ball') return true;
    // v55 the moves and the contact
    if (t === 'move' && o.me && (o.move === 'spin' || o.move === 'dropstep' || o.move === 'bhb')) { mcCue(g, o.label || 'MOVE', false); return false; }
    if (t === 'bump') {
      const now = performance.now(); if ((now - (g.bumpAt || 0) < 900 && !o.won) || !(o.me || o.byMe)) return true;
      g.bumpAt = now;
      // v90 strength: what the contact did (won: he was knocked off it), and in the post how much ground it took
      const stuck = o.post && o.gain < 0.12;
      if (o.me) mcCue(g, o.post ? (o.won ? 'KNOCKED HIM BACK' : stuck ? 'HE WON\'T BUDGE' : 'BACKING HIM DOWN') : o.won ? (o.hip ? 'BUMPED HIM OFF' : 'POWERED THROUGH') : o.hip ? 'HE\'S ON YOUR HIP' : 'CUT OFF', o.post ? stuck : !o.won);
      else mcCue(g, o.won ? (o.post ? 'KNOCKED BACK' : 'BUMPED OFF') : o.post ? (stuck ? 'HOLDING HIM UP' : 'HOLD YOUR GROUND') : o.hip ? 'RIDING HIS HIP' : 'CUT HIM OFF', o.won || (o.post && !stuck));
      if (!o.post) Snd.play('tap');
      return true;
    }
    if (t === 'read') { if (o.me) mcCue(g, 'GREAT READ', false); else if (o.toMe && M.me && !M.autoMe) mcCue(g, "YOU'RE OPEN", false); return true; }   // v116
    if (t === 'crossed') { if (o.byMe) mcCue(g, 'CROSSED', false); else if (o.me) mcCue(g, 'CROSSED', true); return true; }   // v56.2
    if (t === 'reachteach') {   // v56 a reach on the wrong side: the same small call as any other freeze, no banner (Shine)
      if (o.byMe) mcCue(g, 'FROZE HIM', false); else if (o.me) mcCue(g, 'FROZEN', true);
      return true;
    }
    if (t === 'reach') return true;
    if (t === 'post') {
      if (o.me && (o.on || o.why === 'face')) mcCue(g, o.on ? 'POSTING UP' : 'FACING UP', false);
      return true;
    }
    if (t === 'ankles') {   // v51: a fall is the moment of the game; a freeze is a beat
      if (o.fall) {
        if (o.byMe) { bigText('DROPPED', 'gold result ankles', 1400); Snd.play('cheer'); scene('crowd', { burst: 1 }); }
        else if (o.me) mcCue(g, 'DROPPED', true);
        else { onCourtCue(g, 'ankles', { side: o.team === 0 ? 'us' : 'them' }); if (o.team === 0) Snd.play('cheer'); }
      } else if (o.byMe) mcCue(g, 'FROZE HIM', false);
      else if (o.me) mcCue(g, 'FROZEN', true);
      return true;
    }
    return false;
  }
  // ------------------------------------------------------------------ v85 (Shine): SEASON SETTINGS + PLAY BY MOMENTS
  // "after players are introduced to the city a pop up menu comes up where it asks do they want a 24, 32 or 82 game season,
  // quarter lengths 6m or 12m, and play by moments or full game". Once a career (a save from before is asked on its next
  // visit to the hub, with what it plays now already picked); after that it's under PLAYER, MORE.
  const rulesUp = () => !!$('.rs-bg:not(.out)', app);
  function rulesAsk() {
    if (rulesUp()) return true;
    if (!state || isCm() || !state.player || !Sim().setRules || rulesOf() || arrBusy || document.body.classList.contains('mode-game')) return false;
    rulesModal(true); return true;
  }
  function rulesModal(first) {
    if (rulesUp()) return;
    const cur = rulesOf(), n = Sim().regGames(state), pl = (state.schedule || []).some(x => x.played);
    const v = cur ? { games: cur.games, qlen: cur.qlen, play: cur.play } : { games: Sim().RULES.games.indexOf(n) >= 0 ? n : 82, qlen: 6, play: pl ? 'full' : 'moments' };
    v.pre = pgSet() ? 'on' : 'off';
    const opt = (k, val, big, small) => `<button class="rs-o ${v[k] === val ? 'on' : ''}" data-rk="${k}" data-rv="${val}" aria-pressed="${v[k] === val}"><b>${big}</b><small>${small}</small></button>`;
    const bg = document.createElement('div'); bg.className = 'modal-bg rs-bg';
    const t = myTeam();
    bg.innerHTML = `<div class="modal rs"><div class="m-title">${first ? 'YOUR SEASON' : 'SEASON SETTINGS'}</div>
      <div class="m-scroll"><p class="rs-p">${first && t && !pl ? `Welcome to ${esc(t.city)}. How do you want to play it?` : 'How do you want to play it?'}</p>
        <h4>SEASON LENGTH</h4><div class="rs-g">${opt('games', 24, '24', 'GAMES')}${opt('games', 32, '32', 'GAMES')}${opt('games', 82, '82', 'GAMES')}</div>
        <h4>QUARTER LENGTH</h4><div class="rs-g two">${opt('qlen', 6, '6', 'MINUTES')}${opt('qlen', 12, '12', 'MINUTES')}</div>
        <h4>HOW YOU PLAY</h4><div class="rs-g two tx">${opt('play', 'moments', 'MOMENTS', 'The game sims and calls you in for the big plays')}${opt('play', 'full', 'FULL GAME', 'Play every possession yourself')}</div>
        ${window.HR.Pregame ? `<h4>BEFORE THE GAME</h4><div class="rs-g two tx">${opt('pre', 'on', 'WALK IN', 'The tunnel, the locker room and the intros')}${opt('pre', 'off', 'TIP-OFF', 'Straight to the game')}</div>` : ''}
        <p class="rs-n" id="rs-n"></p></div>
      <div class="m-btns">${first ? '' : '<button class="btn" data-rs="no">CANCEL</button>'}<button class="btn gold" data-rs="ok">${first ? "LET'S GO" : 'SAVE'}</button></div></div>`;
    const note = () => { const m = pl && v.games !== n; $('#rs-n', bg).textContent = m ? `This season stays at ${n} games. ${v.games} starts next season.` : first ? 'You can change this later under PLAYER.' : ''; };
    bg.addEventListener('click', e => {
      const o = e.target.closest('[data-rk]'), b = e.target.closest('[data-rs]');
      if (o) { Snd.play('tap'); const k = o.dataset.rk; v[k] = k === 'play' || k === 'pre' ? o.dataset.rv : +o.dataset.rv; $$('[data-rk="' + k + '"]', bg).forEach(x => { x.classList.toggle('on', x === o); x.setAttribute('aria-pressed', x === o); }); note(); return; }
      if (!b) return;
      Snd.play('tap'); bg.classList.add('out'); setTimeout(() => bg.remove(), 150);
      if (b.dataset.rs !== 'ok') return;
      store.set('hr_pregame', v.pre === 'off' ? '0' : '1'); const r = simQ('setRules', state, { games: v.games, qlen: v.qlen, play: v.play }); save(); twSync();
      if ($('#hub-body', ui)) { renderTop(); renderTab(); }
      toast(r && r.games === 'next' ? `Saved. ${v.games} games from next season` : `${r && r.games === 'now' || !pl ? v.games + '-game season' : 'Saved'}, ${v.qlen}-minute quarters`, 'good');
    });
    note(); app.appendChild(bg);
  }
  // ---- the game sims on the arena screen (moments.js View, scene.js simView) and stops to ask
  function momStart(g) {
    const M = g.M, s = g.s, nx = sim('nextGame', state) || {}, Mo = window.HR.Moments, rec = t => (t.w || 0) + '-' + (t.l || 0);
    M.autoMe = true; g.momLive = false; scene('pauseMatch', true);
    g.D = new Mo.Director(M);
    g.V = new Mo.View({ M, D: g.D, my: s.my, opp: s.opp, home: !!s.home, tag: s.playoff ? String(s.label || 'PLAYOFFS').toUpperCase() : 'GAME ' + (nx.week || 1), rec: [rec(s.my), rec(s.opp)], speed: store.get('hr_mospd') || 'NORMAL', esc,
      logo: t => logoURL(t), head: (pl, team, me) => me ? portraitURL(state.player.look, myKit()) : portraitURL(pl.look, kitOf(team ? s.opp : s.my, pl.number)),
      scene: (fn, ...a) => scene(fn, ...a), canvas: () => $('#scene'), ticker: () => momTicker(g),
      play: P => { if (P.type === 'end') Snd.play('buzzer'); else if (P.team === 0 && /three|mid|paint/.test(P.type)) { Snd.play(P.me ? 'cheer' : 'swish'); } else if (P.type !== 'miss') Snd.play('tap'); if (P.type !== 'miss' && P.type !== 'ft' && (P.team === 0) === !!s.home) scene('crowd', { burst: P.big ? 1 : 0.5 }); },
      act: a => { if (a === 'options') { if (!g.paused) mcPause(g); } else { Snd.play('tap'); if (a === 'speed') store.set('hr_mospd', g.V.sp); } } });
    momShow(g);
  }
  function momShow(g) {
    document.body.classList.add('mom-on');
    g.V.mount(show('', 'game momg'));
  }
  // the ticker under the score: your line, who's scoring, the other games tonight
  function momTicker(g) {
    const M = g.M, s = g.s, L = M.me ? M.me.line : {}, out = [], nm = p => esc((p.pl && p.pl.name) || p.name);
    out.push(`<small>YOU</small><span>${L.pts || 0} PTS · ${L.reb || 0} REB · ${L.ast || 0} AST · ${L.fgm || 0}/${L.fga || 0} FG</span>`);
    let W = []; try { const sl = simQ('weekSlate', state) || state.slate; W = (sl && sl.games) || []; } catch (e) { W = []; }
    const T = [0, 1].map(i => M.teams[i].p.filter(p => !p.isMe).sort((a, b) => b.line.pts - a.line.pts)[0]);
    T.forEach((p, i) => { const l = p.line; out.push(`<small>${esc((i ? s.opp : s.my).abbr)}</small><span>${nm(p)} ${l.pts} PTS · ${l.reb} REB · ${l.ast} AST</span>`); });
    W.slice(0, 7).forEach(x => {
      const a = teamById(x[0]), b = teamById(x[1]), c = x[3] && x[4]; if (!a || !b) return;
      const side = (t, v) => `<img src="${logoURL(t)}" alt=""><i>(${t.w || 0}-${t.l || 0})</i><b>${esc(t.abbr)}${v != null ? ' ' + v : ''}</b>`;
      out.push(`<small>${c ? 'FINAL' : 'TONIGHT'}</small><span>${side(a, c ? (c.a === a.id ? c.sa : c.sb) : null)} <em>${c ? '' : 'vs'}</em> ${side(b, c ? (c.a === a.id ? c.sb : c.sa) : null)}</span>`);
    });
    return out;
  }
  function momTick(g) {
    const now = performance.now(), dt = Math.min(0.1, (now - (g.lastT || now)) / 1000);
    if (g.momLive) {
      liveTick(g);
      if (!g.paused && !g.momEnd && g.D.cur) { const why = g.D.over(); if (why && why !== 'final') momOut(g); }
      if (g.momEnd && !g.paused && now > g.momEnd.at) momBack(g);
      return;
    }
    g.lastT = now;
    if (g.paused) { g.V.draw(0.001); return; }
    let r = null;
    try { r = g.V.run(dt, dbgFast ? 40 : 10); } catch (e) { console.warn('moments', e); g.mom = false; scene('simView', null); document.body.classList.remove('mom-on'); simLiveEnd(g); return; }
    if (r === 'end') { finishLive(g); return; }
    if (r && r.ask) {
      const mo = r.ask; Snd.play('perfect');
      if (mo.kind === 'self') { momIn(g, mo); return; }   // you already said yes
      g.V.ask(mo).then(yes => { if (G !== g || g.ended || g.simEnd) return; Snd.play('tap'); if (yes) momIn(g, mo); else { g.D.skip(mo); g.V.hold = 0; } });
    }
  }
  // HOP IN: the same second of the same game, with you on the controls after a count of three
  function momIn(g, mo) {
    const M = g.M; g.mo = mo; g.momEnd = null;
    g.D.begin(mo); M.takeOver(); g.momLive = true; g.paused = true;
    document.body.classList.remove('mom-on');
    scene('simView', null); scene('setCamMode', camMode()); scene('pauseMatch', true);
    renderMC(g); liveTick(g);
    const c = document.createElement('div'); c.className = 'mo-321'; app.appendChild(c);
    let n = 3;
    const step = () => {
      if (G !== g || g.ended) { c.remove(); return; }
      if (!n) { c.remove(); g.paused = false; g.lastT = performance.now(); scene('pauseMatch', false); Snd.play('whistle'); return; }
      c.innerHTML = `<small>${esc(M.off && M.off.team === 0 ? (M.ball.holder === M.me ? 'YOUR BALL' : 'GET OPEN') : M.phase === 'ft' ? 'AT THE LINE' : 'ON DEFENSE')}</small><b>${n--}</b>`; Snd.play('tap');
      setTimeout(step, dbgFast ? 30 : 620);
    };
    step();
  }
  // it's over: what came of it, a beat to see it land, and the sim picks up from there
  function momOut(g, quit) {
    if (!g.momLive || g.momEnd) return;
    try { shUp(null); } catch (e) { /* no thumb down */ } closeLiveMeter(g); if (g.dp && g.dp.down) dzUp(null);
    g.M.handBack(); const r = g.D.finish();
    g.momEnd = { r: quit ? null : r, at: performance.now() + (quit ? 0 : dbgFast ? 60 : 1300) };
    if (!quit && r) { bigText(r.text, (r.good ? 'gold' : 'coral') + ' result', 1200); Snd.play(r.good ? 'cheer' : 'bad'); }
  }
  function momBack(g) {
    const r = g.momEnd.r; g.momEnd = null; g.momLive = false; g.mo = null; g.lastT = performance.now();
    closeLiveMeter(g); $$('.catch, .qbanner, .bigtxt', app).forEach(e => e.remove());
    scene('pauseMatch', true); g.V.R.reset(); g.V.last = null; momShow(g); g.V.hold = 0; if (r) g.V.result(r);
  }

  // PAUSE: everything the old bottom bar had, out of the way of the court
  function mcPause(g) {
    if (g.paused) return;
    g.paused = true; scene('pauseMatch', true); shUp(null); closeLiveMeter(g); if (g.dp && g.dp.down) dzUp(null);
    const M = g.M, V = M.mcView ? M.mcView() : null, l = (M.me && M.me.line) || {};
    const resume = () => { g.paused = false; g.lastT = performance.now(); scene('pauseMatch', !!g.mom && !g.momLive); }, R = rulesOf();
    const open = () => modal({ title: 'PAUSED', cls: 'mc-pause', cancel: false,
      html: `<div class="m-body mc-pm">${g.mom ? '' : `<div class="mc-pm-g" style="--gc:${gradeColor(V ? V.letter : '')}"><b>${esc(V ? V.letter : '-')}</b><small>TEAMMATE GRADE</small></div>`}
        <div class="mc-pm-l">${l.pts || 0} PTS · ${l.reb || 0} REB · ${l.ast || 0} AST · ${l.stl || 0} STL · ${l.blk || 0} BLK · ${l.fgm || 0}/${l.fga || 0} FG</div></div>`,
      buttons: [{ label: 'RESUME', value: 'r', cls: 'teal' }, ...(g.momLive ? [{ label: 'BACK TO SIM', value: 'back' }] : []), { label: 'CAMERA: ' + (camMode() === 'behind' ? 'BEHIND' : 'SIDELINE'), value: 'cam' },
        { label: (R ? 'NEXT GAME: ' : '') + gameQ(g) + '-MIN QUARTERS', value: 'q' }, { label: 'SOUND: ' + (Snd.muted ? 'OFF' : 'ON'), value: 'snd' },
        R && careerG(g) ? { label: 'NEXT GAME: ' + (R.play === 'moments' ? 'PLAY BY MOMENTS' : 'FULL GAME'), value: 'play' } : { label: store.get('hr_mc') === '0' ? 'NEXT GAME: CLASSIC SIM' : 'NEXT GAME: MYCAREER', value: 'style' },
        ...(window.HR.Pregame && careerG(g) ? [{ label: 'PREGAME WALK-IN: ' + (pgSet() ? 'ON' : 'OFF'), value: 'pre' }] : []),
        { label: 'SIM TO END', value: 'sim', cls: 'coral' }, { label: 'QUIT GAME', value: 'quit', cls: 'danger' }] })
      .then(v => {
        if (G !== g || g.ended) return;
        if (v === 'cam') { ACT.cam(); open(); return; }
        if (v === 'q') { ACT.qlen(); open(); return; }
        if (v === 'snd') { ACT.mute(); open(); return; }
        if (v === 'play') { simQ('setRules', state, { play: R.play === 'moments' ? 'full' : 'moments' }); save(); open(); return; }
        if (v === 'pre') { store.set('hr_pregame', pgSet() ? '0' : '1'); open(); return; }
        if (v === 'back') { resume(); momOut(g, true); return; }
        if (v === 'style') { const c = store.get('hr_mc') === '0'; store.set('hr_mc', c ? '1' : '0'); toast(c ? 'MyCareer play from your next game' : 'The classic sim view from your next game', 'good'); open(); return; }
        if (v === 'sim') { resume(); simLiveEnd(g); return; }
        if (v === 'quit') {
          g.ended = true; cancelAnimationFrame(g.raf); scene('stopMatch'); G = null;
          $$('.catch, .qbanner, .bigtxt', app).forEach(e => e.remove());
          goHub('today'); return;
        }
        resume();
      });
    open();
  }
  // the final screen: what moved your teammate grade
  function tgCard(tg) {
    if (!tg || !tg.letter) return '';
    const sum = {}; (tg.log || []).forEach(e => { sum[e[1]] = (sum[e[1]] || 0) + e[0]; });
    const rows = Object.keys(sum).map(k => [k, sum[k]]).sort((a, b) => b[1] - a[1]);
    const good = rows.filter(r => r[1] > 0).slice(0, 3), bad = rows.filter(r => r[1] < 0).slice(-2).reverse();
    const li = (r, up) => `<li class="${up ? 'up' : 'dn'}">${up ? '+' : '-'} ${esc(String(r[0]).toUpperCase())}</li>`;
    return `<div class="card pg-tg"><small class="pg-def-h">TEAMMATE GRADE <b style="color:${gradeColor(tg.letter)}">${esc(tg.letter)}</b>${tg.fire ? ' · ON FIRE x' + tg.fire : ''}</small>
      <ul>${good.map(r => li(r, true)).join('')}${bad.map(r => li(r, false)).join('')}</ul></div>`;
  }
  // v48 the 1v1's own top bar and buttons (the same ids, so liveTick drives it like any live game)
  function renderStreet(g) {
    if (g.prac) { renderPractice(g); return; }
    const s = g.s, nm = (t, side) => `<span class="sb-abbr" style="background:${t.primary};color:${onColor(t.primary)}">${esc(t.abbr)}</span>`;
    if (g.mc) {   // v54 (Shine: "make the new game mechanics in 1v1 in the park"): the MyCareer controls on the full-screen court
      show(`<div class="sb live street mc"><div class="sb-side">${nm(s.my)}<b class="sb-score" id="sc-us">0</b><i class="poss" id="po-us"></i></div>
          <div class="sb-mid"><b>FIRST TO ${g.street.to}</b><span>1s &amp; 2s</span></div>
          <div class="sb-side r"><i class="poss" id="po-them"></i><b class="sb-score" id="sc-them">0</b>${nm(s.opp)}</div>
          <div class="shotclk" id="shotclk">14</div></div>
        <button class="mc-pz" data-act="pause" aria-label="Pause"><i></i><i></i></button>
        <div class="mc-tg st" id="mc-tg"><span class="mc-fb" id="mc-fb"><i id="mc-ff"></i><em>ON FIRE</em></span></div>
        <div class="mc-line" id="ml"></div>
        <div class="bhc" id="bhc"></div>
        <div class="pflash" id="pflash"></div>
        <div class="cue" id="cue"></div>
        <div class="smeter" id="smeter"></div>
        <div class="mc-feed" id="feed"><div class="fl q">${esc('1v1 with ' + g.street.first + '. First to ' + g.street.to + (g.street.only != null ? '. You have the ball every time.' : ', make it take it. Miss and it\'s the other man\'s ball.'))}</div></div><div class="mc-gd" id="mc-gd"></div>
        <div class="gpanel live mc handling" id="gpl">
          <div class="dz" id="dz">
            <div class="dz-l"><div class="dz-mv" id="dz-mv"></div>
              <div class="dcirc stick" id="dcirc"><canvas id="dz-tr" width="200" height="200"></canvas><i class="dc-mid"></i><i class="dc-knob" id="dc-knob"></i>
                <b class="dc-a u">DRIVE</b><b class="dc-a l"></b><b class="dc-a r"></b><b class="dc-a d"></b></div>
              <div class="dz-tip" id="dz-tip"></div></div>
            <div class="dz-r mc-r" id="dz-r"></div></div>
        </div>
        <div class="sheet" id="sheet"></div>`, 'game mcg');
      g.dzMode = 'stick'; g.dzKey = null; g.tgL = '';
      setLine(g.M.me ? g.M.me.line : s.myLine);
      return;
    }
    show(`<div class="sb live street"><div class="sb-side">${nm(s.my)}<b class="sb-score" id="sc-us">0</b><i class="poss" id="po-us"></i></div>
        <div class="sb-mid"><b>FIRST TO ${g.street.to}</b><span>1s &amp; 2s</span></div>
        <div class="sb-side r"><i class="poss" id="po-them"></i><b class="sb-score" id="sc-them">0</b>${nm(s.opp)}</div>
        <div class="shotclk" id="shotclk">14</div></div>
      <div class="bhc" id="bhc"></div>
      <div class="pflash" id="pflash"></div>
      <div class="cue" id="cue"></div>
      <div class="smeter" id="smeter"></div>
      <div class="gpanel live" id="gpl">
        <div class="feed" id="feed"><div class="fl q">${esc('1v1 with ' + g.street.first + '. First to ' + g.street.to + (g.street.only != null ? '. You have the ball every time.' : ', make it take it. Miss and it\'s the other man\'s ball.'))}</div></div>
        <div class="pad" id="pad"></div>
        <div class="dz" id="dz">
          <div class="dz-l"><div class="dz-mv" id="dz-mv"></div>
            <div class="dcirc" id="dcirc"><canvas id="dz-tr" width="200" height="200"></canvas><i class="dc-mid"></i><i class="dc-knob" id="dc-knob"></i>
              <b class="dc-a u">DRIVE</b><b class="dc-a l"></b><b class="dc-a r"></b><b class="dc-a d"></b></div>
            <div class="dz-tip" id="dz-tip"></div></div>
          <div class="dz-r" id="dz-r"></div></div>
        <div class="gctl">
          <button class="btn sm ${camMode() === 'behind' ? 'teal' : ''}" data-act="cam" id="b-cam" aria-label="Camera">CAM</button>
          <button class="btn sm ibtn" data-act="mute" aria-label="Sound">${glyph(Snd.muted ? 'mute' : 'sound')}</button>
          <button class="btn sm grow" data-act="pause" id="b-pause">PAUSE</button>
        </div>
      </div>
      <div class="sheet" id="sheet"></div>`, 'game');
  }
  // v13 (Shine): how fast the game plays itself while it doesn't need you
  const SIMXS = [4, 8, 2];
  const simX = () => { const v = +store.get('hr_simx'); return SIMXS.indexOf(v) >= 0 ? v : 4; };
  const PAD = {
    off: [['call', "I'M OPEN", 'teal main'], ['cut', 'CUT', 'coral']],
    def: [['contest', 'CONTEST', 'teal main'], ['steal', 'STEAL', 'coral'], ['press', 'PRESS UP', '']]
  };
  const SIM_TXT = { inbound: 'INBOUND', ft: 'FREE THROWS', break: 'QUARTER BREAK', intro: 'JUMP BALL', jump: 'JUMP BALL', final: 'FINAL' };
  function padHTML(g, st) {
    if (g.exh) return `<div class="pad-wait">SPECTATING</div>`;
    const M = g.M, L = PAD[st];
    if (!L) {
      if (st === 'sim') return `<div class="pad-wait sim"><b><i></i><i></i>${esc(SIM_TXT[M.phase] || 'SIMULATING')}</b><small>YOU GET THE CONTROLS WHEN THE PLAY COMES TO YOU</small></div>`;
      if (st === 'ft') return `<div class="pad-wait sim"><b>YOUR FREE THROW</b><small>HOLD ANYWHERE, LET GO IN THE GOLD</small></div>`;
      return `<div class="pad-wait">${esc(SIM_TXT[M.phase] || (st === 'busy' ? '' : ''))}</div>`;
    }
    return `<div class="pad-row n${L.length}">${L.map(b => `<button class="btn pbtn ${b[2]} ${b[0] === 'press' && M.user.tight ? 'gold' : ''}" data-act="lv" data-arg="${b[0]}">${esc(b[0] === 'press' && M.user.tight ? 'BACK OFF' : b[1])}</button>`).join('')}</div>`;
  }
  // the buttons beside the dribble circle
  function dzButtons(g, st) {
    const M = g.M;
    if (st === 'passing') {
      const T = M.passTargets();
      return `<div class="dz-pass">${T.map(t => `<button class="btn pbtn ${t.lane ? (t.open > 2.2 ? 'open' : t.open > 1.2 ? 'ok' : 'tight') : 'nolane'}" data-act="lv" data-arg="pass:${t.i}"><b>${esc(t.name)}</b><small>${esc(t.pos || '')}${t.lane ? (t.open > 2.2 ? ' · OPEN' : '') : ' · LANE'}</small></button>`).join('')}</div>
        <button class="btn pbtn back" data-act="lv" data-arg="back">BACK</button>`;
    }
    if (g.street) return `<button class="btn pbtn gold main" data-act="lv" data-arg="shoot">${st === 'drive' ? 'FINISH' : 'SHOOT'}</button>`;
    return `<button class="btn pbtn gold main" data-act="lv" data-arg="shoot">${st === 'drive' ? 'FINISH' : 'SHOOT'}</button>
      <button class="btn pbtn teal" data-act="lv" data-arg="passm">${st === 'drive' ? 'KICK OUT' : 'PASS'}</button>`;
  }
  // ------------------------------------------------------------------ v13 the dribble circle (Shine's spec)
  // One finger in the grey circle. Inside it the finger IS the ball: where it sits is where your weight and the ball go,
  // and changing direction is a dribble move. Dragging it out of the circle commits the drive that way. Lifting it inside
  // the circle stops and holds a stationary dribble. The reading of the gesture is HR.Dribble (dribble.js); this only
  // measures the finger against the circle, sends it on, and draws the knob and the trail.
  function dzPoint(g, e) {
    let r = g.dp && g.dp.down && g.dp.rect;   // v67 measured once when the thumb lands, not on every move
    if (!r) { const c = $('#dcirc', ui); if (!c) return null; r = c.getBoundingClientRect(); if (g.dp) g.dp.rect = r; }
    const R = r.width / 2;
    if (R < 4) return null;
    return { x: (e.clientX - (r.left + R)) / R, y: -(e.clientY - (r.top + R)) / R };
  }
  function dzSend(g, kind) {
    const dp = g.dp, M = g.M; if (!M || !M.pad) return;
    if (g.mc) { mcSend(g, kind); return; }
    if (kind === 'up') { M.pad('up'); return; }
    let x = dp.x, y = dp.y;
    if (g.tut && g.tut.pad) { const q = g.tut.pad(kind, x, y); if (!q) return; x = q[0]; y = q[1]; }   // v18: a lesson can keep the finger from leaving the circle
    M.pad(kind, x, y, scene('camBasis') || null);
  }
  function dzDown(e) {
    const g = G; if (!g || !g.live || g.ended || g.exh || !g.dp) return;
    const c = e.target.closest && e.target.closest('#dcirc'); if (!c || g.dp.down) return;
    g.dp.rect = null;
    const pt = dzPoint(g, e); if (!pt || Math.hypot(pt.x, pt.y) > 1.02) return;
    e.preventDefault();
    const dp = g.dp; dp.down = true; dp.id = e.pointerId; dp.x = pt.x; dp.y = pt.y; dp.trail.length = 0;
    try { c.setPointerCapture(e.pointerId); } catch (err) { /* older browsers: window listeners still get it */ }
    dzSend(g, 'down');
    if (!dp.used) { dp.used = true; store.set('hr_dztip', String((+store.get('hr_dztip') || 0) + 1)); store.set('hr_v55tip', String((+store.get('hr_v55tip') || 0) + 1)); }
  }
  function dzMove(e) {
    const g = G; if (!g || !g.live || !g.dp || !g.dp.down || e.pointerId !== g.dp.id) return;
    const pt = dzPoint(g, e); if (!pt) return;
    // the browser batches fast finger moves: feed every sample so a quick crossover isn't lost between frames
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (evs && evs.length > 1) for (let i = 0; i < evs.length - 1; i++) { const q = dzPoint(g, evs[i]); if (q) { g.dp.trail.push([q.x, q.y, performance.now()]); g.dp.x = q.x; g.dp.y = q.y; dzSend(g, 'move'); } }   // v67 the engine gets them too, not just the trail
    g.dp.x = pt.x; g.dp.y = pt.y; g.dp.trail.push([pt.x, pt.y, performance.now()]);
    dzSend(g, 'move');
  }
  function dzUp(e) {
    const g = G; if (!g || !g.dp || !g.dp.down || (e && e.pointerId !== g.dp.id)) return;
    g.dp.down = false; g.dp.id = null;
    if (g.live && !g.ended) dzSend(g, 'up');
  }
  const V55_TIPS = ['NEW: DRAW A CIRCLE INSIDE = SPIN MOVE', 'NEW: PULL BACK + SHOOT = FADEAWAY'];   // v55.1 for players past the first tips
  const DZ_TIPS = ['DRAG INSIDE THE CIRCLE TO DRIBBLE', 'CHANGE DIRECTION TO CROSS OVER', 'DRAG OUT OF THE CIRCLE TO DRIVE', 'LIFT YOUR FINGER TO HOLD', 'HOLD SHOOT, LET GO AT THE TOP', 'TAP SHOOT FOR A SHOT FAKE', 'PASS WHILE YOU ARE UP: HE GIVES IT AWAY IN THE AIR', 'PULL BACK + SHOOT = FADEAWAY', 'DRAW A CIRCLE INSIDE = SPIN MOVE'];
  function dzDraw(g, st) {
    const M = g.M, P = M.padState && M.padState(), c = $('#dcirc', ui), kn = $('#dc-knob', ui); if (!P || !c || !kn) return;
    const dp = g.dp, R = c.clientWidth / 2 || 70, now = performance.now();
    // the knob is the finger itself while it's down (no lag); with no finger it rides home with the ball
    let x = dp.down ? dp.x : P.x, y = dp.down ? dp.y : P.y;
    const r = Math.hypot(x, y), out = P.st === 'out' || st === 'drive';
    if (r > 1.45) { x *= 1.45 / r; y *= 1.45 / r; }
    kn.style.transform = `translate(${(x * R).toFixed(1)}px, ${(-y * R).toFixed(1)}px)`;
    c.classList.toggle('on', dp.down && !out); c.classList.toggle('out', out); c.classList.toggle('edge', dp.down && !out && r > 0.78);
    c.classList.toggle('lh', P.side < 0);
    // the trail: where the finger has just been
    const cv = $('#dz-tr', ui), k = cv && cv.getContext('2d');
    if (k) {
      const W = cv.width, s = W / 2 / 1.45; k.clearRect(0, 0, W, W);
      while (dp.trail.length && now - dp.trail[0][2] > 260) dp.trail.shift();
      for (let i = 1; i < dp.trail.length; i++) {
        const a = dp.trail[i - 1], b = dp.trail[i], al = 1 - (now - b[2]) / 260;
        k.strokeStyle = out ? `rgba(255,210,63,${(al * 0.8).toFixed(2)})` : `rgba(240,240,255,${(al * 0.55).toFixed(2)})`; k.lineWidth = 3 + al * 5; k.lineCap = 'round';
        k.beginPath(); k.moveTo(W / 2 + a[0] * s, W / 2 - a[1] * s); k.lineTo(W / 2 + b[0] * s, W / 2 - b[1] * s); k.stroke();
      }
    }
    // the move it just read
    const mv = $('#dz-mv', ui);
    if (mv) {
      const lab = out ? (M.me && M.me.act && M.me.act.type === 'stepb' ? 'STEP-BACK' : 'DRIVE') : (P.label || '');
      if (mv.dataset.k !== lab + '|' + (out ? 0 : P.mt)) { mv.dataset.k = lab + '|' + (out ? 0 : P.mt); mv.textContent = lab; mv.className = 'dz-mv' + (lab ? ' on' : '') + (out ? ' drv' : ''); if (lab) retrigger(mv, 'pop'); }
    }
    const tip = $('#dz-tip', ui);
    if (tip) { const n = +store.get('hr_dztip') || 0, t = st === 'shot' ? 'LET GO AT THE TOP OF YOUR JUMP' : g.M.me && g.M.me.postUp ? 'UP = BACK DOWN · FLICK = DROP STEP · CIRCLE = SPIN' : n < 6 ? (out ? 'SLIDE BACK INSIDE TO PULL UP' : DZ_TIPS[Math.floor(now / 2200) % DZ_TIPS.length]) : (+store.get('hr_v55tip') || 0) < 5 ? (out ? '' : V55_TIPS[Math.floor(now / 2600) % V55_TIPS.length]) : ''; if (tip.textContent !== t) tip.textContent = t; }
  }
  // what just pulled you into the play
  const CUE = { ball: 'YOUR BALL', pass: 'COMING TO YOU', play: 'PLAY FOR YOU', cut: 'CUT TO THE RIM', screen: "YOU'RE THE SCREENER", roll: 'ROLL TO THE RIM', post: 'POST UP',
    call: 'CALLING FOR IT', kick: 'KICK-OUT IS YOURS', open: "YOU'RE OPEN", board: 'GET THE BOARD', man: 'YOUR MAN HAS IT', manplay: 'PLAY FOR YOUR MAN', help: 'HELP! DRIVE COMING', lane: 'PASSING LANE' };
  function cue(g, why, fresh) {
    const el = $('#cue', ui); if (!el) return;
    let t = CUE[why] || '';
    if (why === 'play' && g.M.off && g.M.off.callName) t = 'PLAY FOR YOU · ' + String(g.M.off.callName).toUpperCase();
    if (!t) { el.classList.remove('on'); return; }
    const def = why === 'man' || why === 'manplay' || why === 'help' || why === 'lane';
    el.textContent = t; el.className = 'cue on' + (def ? ' def' : ''); retrigger(el, 'pop');
    clearTimeout(g.cueT); g.cueT = setTimeout(() => { if (el.isConnected) el.classList.remove('on'); }, 1900);
    if (fresh) Snd.play('tap');
  }
  // v124 (Shine): the crowd and the floor (courtsound.js). Told every frame what kind of building this is and whose
  const panAt = (x, z) => { const q = scene('project', x, 1, z); return q ? clamp(q.x * 2 - 1, -1, 1) : 0; };
  function courtSound(g) {
    const CS = window.HR && window.HR.CourtSound, s = g.s; if (!CS || !Snd.ctx || g.tut) return;
    try {
      CS.update(g.M, { ctx: Snd.ctx, mode: g.warm || g.prac ? 'gym' : g.street ? 'park' : 'arena', home: g.allstar ? null : g.exh || s.home ? 0 : 1, names: [s.my && s.my.name, s.opp && s.opp.name],
        speed: g.exh ? g.speed : g.spd, paused: !!g.paused, sim: !!(g.simEnd || (g.mom && !g.momLive)), muted: Snd.muted, pan: panAt });
    } catch (e) { console.warn('court sound', e); }
  }
  function liveTick(g) {
    const M = g.M, v = M.view();
    // scoreboard
    [['#sc-us', v.score[0]], ['#sc-them', v.score[1]]].forEach(([id, val]) => { const el = $(id, ui); if (el && el.textContent !== String(val)) { el.textContent = val; retrigger(el, 'bump'); } });
    const qe = $('#sb-q', ui), ce = $('#sb-clock', ui), sc = $('#shotclk', ui);
    if (qe) { const q = g.tut && g.tut.period ? g.tut.period : v.quarter > 4 ? 'OT' + (v.ot > 1 ? v.ot : '') : 'Q' + v.quarter; if (qe.textContent !== q) qe.textContent = q; }
    if (ce) { const c = mmss(v.clock); if (ce.textContent !== c) ce.textContent = c; }
    if (sc) {
      const on = v.shotOn && (v.phase === 'live' || v.phase === 'inbound'), t = on ? (v.shot < 5 ? Math.max(0, v.shot).toFixed(1) : String(Math.ceil(v.shot))) : '';
      if (sc.textContent !== t) sc.textContent = t;
      sc.classList.toggle('low', on && v.shot < 5); sc.classList.toggle('off', !on);
    }
    const pu = $('#po-us', ui), pt = $('#po-them', ui);
    if (pu) pu.classList.toggle('on', v.poss === 0 && v.phase !== 'final'); if (pt) pt.classList.toggle('on', v.poss === 1 && v.phase !== 'final');
    // your controls
    let st = M.userState();
    const hasB = st === 'ball' || st === 'drive' || (st === 'busy' && M.ball.holder === M.me);
    if (g.passing && hasB) st = 'passing'; else g.passing = false;
    if (st === 'shot') { if (!g.meter) openLiveMeter(g, 'shot'); }
    else if (st === 'ft') { if (!g.meter) openLiveMeter(g, 'ft'); }
    else if (g.meter && !g.meter.done) closeLiveMeter(g, g.meter.kind === 'shot' && g.sh && g.sh.down);
    // v13 (Shine): the game plays itself until it needs you. Fast while you're only watching; the moment the play comes
    // to you it drops (through a beat of slow motion) to real time and the controls come up
    const now = performance.now(), rdt = Math.min(0.1, (now - (g.lastT || now)) / 1000); g.lastT = now;
    if (!g.exh && !g.tut && !g.street && !g.mc) {
      const simming = st === 'sim' && (v.phase === 'live' || v.phase === 'inbound' || v.phase === 'ft' || v.phase === 'break');
      if (g.slow > 0) g.slow -= rdt;
      const want = simming ? simX() : g.slow > 0 ? 0.55 : 1;
      g.spd += (want - g.spd) * (1 - Math.exp(-rdt * (want < g.spd ? 22 : simming ? 2.6 : 5)));
      if (Math.abs(want - g.spd) < 0.02) g.spd = want;
      scene('setMatchSpeed', g.spd); scene('setSimView', clamp((g.spd - 1) / 2, 0, 1));
      if (g.simming !== simming) { g.simming = simming; const pl = $('#gpl', ui); if (pl) pl.classList.toggle('simming', simming); }
    }
    // the dribble circle stays in the page for the whole game (a finger on it is never cut off by a redraw)
    const dzOn = g.mc ? true : (hasB || st === 'passing' || (st === 'shot' && !!g.dzOn) || !!(g.sh && g.sh.down)) && (!g.tut || !!g.tut.circle);   // the button under a holding thumb never goes away
    if (g.dzOn !== dzOn) {
      g.dzOn = dzOn; const pl = $('#gpl', ui); if (pl) pl.classList.toggle('handling', dzOn);
      if (!dzOn && g.dp && g.dp.down) dzUp(null);
    }
    if (g.mc) mcTick(g, st, hasB);
    else if (dzOn) {
      const bk = st === 'shot' || (g.sh && g.sh.down) ? (g.dzKey || 'ball') : st === 'passing' ? 'passing' + Math.floor(M.time * 4) : st === 'drive' ? 'drive' : 'ball';
      if (g.dzKey !== bk) { g.dzKey = bk; const r = $('#dz-r', ui); if (r) r.innerHTML = dzButtons(g, st); }
      if (g.dp.down) dzSend(g, 'move');   // keeps the camera basis fresh, and picks the finger up if the ball arrives under it
      dzDraw(g, st);
    } else g.dzKey = null;
    const key = dzOn ? 'dz' : st + (st === 'def' ? (M.user.tight ? 't' : '') : '') + (st === 'sim' ? v.phase : '');
    if (g.padKey !== key) { g.padKey = key; const pd = $('#pad', ui); if (pd) pd.innerHTML = dzOn ? '' : padHTML(g, st); }
    if (g.warm) warmHud(g);
    if (!g.tut && M.time - (g.lineT || 0) > 0.5) { g.lineT = M.time; if (M.me) setLine(M.me.line); }
    const bh = M.phase === 'live' || M.phase === 'inbound' ? (M.ball.holder || (M.ball.shot && M.ball.shot.by) || null) : M.phase === 'ft' && M.ftS ? M.ftS.by : null;
    if (bh !== g.bh && !g.tut) { g.bh = bh; handlerCard(g, bh); }
    if (g.dbgAuto && st === 'ball' && M.me && M.me.hold > 0.8) { M.autoMe = true; }
    if (g.tut && g.tut.tick) { try { g.tut.tick(rdt, st); } catch (e) { if (!g.tutErr) { g.tutErr = true; console.warn('tutorial tick', e); } } }
  }
  // the shot meter rides on your real shooting motion: the marker is your rise, the gold window is the top of your jump
  function openLiveMeter(g, kind) {
    // v13.1 (Shine: "the shooting should be hold and release"): hold SHOOT and he goes up, the bar beside him fills with
    // his rise, let go in the gold at the top of the jump. Free throws: hold anywhere, the bar fills, let go in the gold.
    const M = g.M, me = M.me, el = $('#smeter', ui); if (!el || !me) return;
    const ft = kind === 'ft', ftR = me.a && +me.a.ft || 60;
    // v57 (Shine: "a meter with a green tip depending on your attributes, like 2K"): the meter fills while you hold; the
    // green is the tip at the top and its size is the engine's call (the rating for this shot, the contest, fades, range,
    // fire). Let go in the green for a green: the top of the jump is the middle of it.
    const A = me.act, rel = A && A.relT ? A.relT : A && A.kind === 'dunk' ? 0.36 : A && A.kind === 'layup' ? 0.4 : 0.52, TOP = 0.96;   // v70 a finish from further out takes longer to get up
    const w = M.greenWindow ? M.greenWindow(ft ? 'ft' : null) : (ft ? clamp(0.06 + (ftR - 50) / 500, 0.04, 0.17) : 0.08);
    // v86: a free throw fills at this shooter's pace for this one (steady for a good FT rating, a little quicker or slower each time for a poor one)
    const m = { zoneStart: TOP - w, zoneWidth: w, speed: 0.95, pace: ft && M.ftPace ? M.ftPace() : 1 }, span = rel / (TOP - w / 2), FT_TOP = 0.42;   // v86.1 a free throw's wobble is in the top of the fill
    el.className = 'smeter on' + (ft ? ' ft' : '');
    // v57.1 (Shine's picture: "curved and green at the end"): a thin hooked meter, a point at the bottom, bowing up and
    // over to the right, getting wider toward the tip; the green is the tip
    el.innerHTML = `<svg class="sm-svg" viewBox="0 0 40 104" aria-hidden="true"><path class="sm-tr" d="${meterSeg(0, 1)}"/><path class="sm-f" d=""/><path class="sm-z" d="${meterSeg(m.zoneStart, Math.min(1, m.zoneStart + m.zoneWidth))}"/><path class="sm-ol" d="${meterSeg(0, 1)}"/></svg><b class="sm-j"></b>`;
    const fillP = $('.sm-f', el), judge = $('.sm-j', el);
    const fill = { style: {} }; Object.defineProperty(fill.style, 'height', { set(v) { const k = parseFloat(v) / 100; fillP.setAttribute('d', k > 0.002 ? meterSeg(0, Math.min(1, k)) : ''); } });
    const G_ = g.meter = { done: false, kind, catcher: null, pos: 0, holding: false, pid: null, last: performance.now(), t0: performance.now() };
    const posNow = () => ft ? G_.pos : me.act && me.act.pace && M.meterAt ? clamp(M.meterAt() * (TOP - w / 2), 0, 1)   // v86.1 a jumper's meter is the engine's: it changes pace as he leaves the floor
      : clamp(((me.act && me.act.t) || 0) / (me.act && me.act.relT ? me.act.relT / (TOP - w / 2) : span), 0, 1);
    const place = () => {      // beside your player, on whichever side has room
      const q = scene('project', me.x, 1.15, me.z), cv = $('#scene'), ar = app.getBoundingClientRect(), cr = cv && cv.getBoundingClientRect();
      if (!q || !cr || !cr.width) return;
      const x = cr.left - ar.left + q.x * cr.width, y = cr.top - ar.top + q.y * cr.height, right = x < ar.width - 64;
      el.style.transform = `translate(${Math.round(clamp(x + (right ? 30 : -42), 6, ar.width - 20))}px, ${Math.round(clamp(y - 38, 70, ar.height - 90))}px)`;
    };
    const loop = now => {
      if (G_.done) return;
      const dt = Math.min(0.05, (now - G_.last) / 1000); G_.last = now;
      if (ft && G_.holding) { G_.pos += m.speed * dt / (G_.pos >= FT_TOP ? m.pace : 1); if (G_.pos >= 1) { G_.pos = 1; stop(); return; } }   // held too long: it goes anyway, late
      fill.style.height = (posNow() * 100).toFixed(1) + '%';
      place();
      G_.raf = requestAnimationFrame(loop);
    };
    const stop = () => {
      if (G_.done) return;
      G_.done = true; cancelAnimationFrame(G_.raf); if (G_.catcher) G_.catcher.remove();
      if (!ft) m.step = me.act && me.act.pace && M.meterRate ? (TOP - w / 2) * M.meterRate() / 60 : (TOP - w / 2) / (60 * ((me.act && me.act.relT) || rel));   // v86 how far the meter moves in one step of the game
      const t = greenTiming(posNow(), m);
      fill.style.height = (posNow() * 100).toFixed(1) + '%'; el.classList.add('hit', t.cls);
      if (judge) judge.textContent = g.tut ? '' : t.label;
      if (!g.tut) {   // v18: the tutorial flashback lets the shot go without marking it
        bigText(t.label, t.cls + ' judge', 700);
        Snd.play(t.v >= 1 ? 'perfect' : t.v >= 0.7 ? 'tap' : 'bad');
        if (t.v >= 1) flash('#3ddc5a');
      }
      if (ft) { M.ftHold && M.ftHold(false); M.releaseFT(t.v); } else M.release(t.v);
      setTimeout(() => { if (g.meter === G_) closeLiveMeter(g); }, 500);
    };
    G_.stop = stop;
    if (ft) {    // a free throw has no button: hold anywhere on the screen
      const catcher = G_.catcher = document.createElement('div'); catcher.className = 'catch'; app.appendChild(catcher);
      catcher.addEventListener('pointerdown', e => {
        if (G_.done || G_.holding || performance.now() - G_.t0 < 120) return;
        e.preventDefault(); G_.holding = true; G_.pid = e.pointerId; G_.pos = 0; G_.last = performance.now();
        if (M.ftHold) M.ftHold(true);
        Snd.play('tap');
      });
    }
    place();
    G_.raf = requestAnimationFrame(loop);
  }
  function closeLiveMeter(g, late) {
    const G_ = g.meter; if (!G_) return;
    const el = $('#smeter', ui);
    if (late && !G_.done && !g.tut) { bigText('LATE', 'coral judge', 700); Snd.play('bad'); }   // you never let go: it left your hand on the way down
    G_.done = true; cancelAnimationFrame(G_.raf); if (G_.catcher) G_.catcher.remove();
    if (G_.kind === 'ft' && g.M.ftHold) g.M.ftHold(false);
    g.meter = null; if (el) el.className = 'smeter';
  }
  // the SHOOT / FINISH button is held, not tapped: down starts the shot, up lets it go
  function shDown(e) {
    const g = G; if (!g || !g.live || g.ended || g.exh || !g.sh || g.sh.down) return;
    const b = e.target.closest && e.target.closest('[data-arg="shoot"]'); if (!b || !ui.contains(b)) return;
    if (e.button != null && e.button > 0) return;
    const M = g.M, st = M.userState();
    const early = st !== 'ball' && st !== 'drive' && st !== 'shot';
    if (early && (g.tut || !M.mayQueue || !M.mayQueue('shoot'))) return;   // v67 pressed a beat early (mid-spin, the pass still in the air): he shoots the moment he can
    if (g.callAt && performance.now() - g.callAt < 450) return;            // that was the end of tapping CALL, not a shot
    if (g.tut && !(g.tut.shoot && g.tut.shoot())) return;   // v18: the lesson says when the button is live
    e.preventDefault();
    g.sh.down = true; g.sh.id = e.pointerId; g.sh.b = b; b.classList.add('held');
    M.shotHold(true);
    if (st !== 'shot') { Snd.play('tap'); M.command('shoot'); }
    if (M.userState() === 'shot' && !g.meter) openLiveMeter(g, 'shot');
  }
  function shUp(e) {
    const g = G; if (!g) return;
    if (g.meter && g.meter.kind === 'ft' && g.meter.holding && (!e || e.pointerId === g.meter.pid)) { g.meter.stop(); return; }
    if (!g.sh || !g.sh.down || (e && e.pointerId !== g.sh.id)) return;
    g.sh.down = false; g.sh.id = null; if (g.sh.b) g.sh.b.classList.remove('held'); g.sh.b = null;
    if (g.M && g.M.shotHold) g.M.shotHold(false);
    if (e && g.live && !g.ended && !g.tut && !g.prac && g.M && g.M.pumpFake && g.M.pumpFake()) { if (g.meter) closeLiveMeter(g); bigText('SHOT FAKE', 'judge', 500); return; }   // v134 a tap is the fake, a hold is the shot
    if (g.live && !g.ended && g.meter && g.meter.kind === 'shot' && !g.meter.done) g.meter.stop();
  }
  const MOVE_TXT = { cross: 'CROSSOVER', hesi: 'HESI', step: 'STEP-BACK' };
  // v11.2 (Shine: "I can't tell if a shot went in, or when someone's shooting"): a play-by-play call under the
  // scoreboard for every key moment, both teams, in that team's colour: the shot going up, made / missed, the board,
  // blocks, steals, charges, fouls, violations
  function playFlash(g, kind, big, small, team) {
    const el = $('#pflash'); if (!el) return;
    const t = team === 0 ? g.s.my : team === 1 ? g.s.opp : null;
    el.className = 'pflash ' + kind; void el.offsetWidth; el.className = 'pflash on ' + kind;
    el.style.setProperty('--tc', t ? t.primary : '#f4f1ff');
    el.innerHTML = `<b>${esc(big)}</b>${small ? `<small>${esc(small)}</small>` : ''}`;
    clearTimeout(g.pfT); g.pfT = setTimeout(() => { if (el.isConnected) el.classList.remove('on'); }, kind === 'shot' ? 1500 : 1700);
  }
  // v59 (Shine: "revamp the finishing"): what the finish was, on the play call
  const FIN_TXT = { dunk: 'ONE-HAND JAM', dunkweak: 'DUNK', dunk2: 'TWO-HAND JAM', tomahawk: 'TOMAHAWK', windmill: 'WINDMILL', dunkrev: 'REVERSE JAM', toma2: 'TWO-HAND TOMAHAWK', clutch: 'DOUBLE CLUTCH', glide: 'TAKEOFF FROM WAY OUT', cradle: 'ROCK THE CRADLE', btl: 'BETWEEN THE LEGS', spin360: '360', spinmill: '360 WINDMILL', poster2: 'POSTER ATTEMPT', posthawk: 'POSTER ATTEMPT', poster: 'POSTER ATTEMPT', layup: 'LAYUP', scoop: 'UNDERHAND SCOOP', revlay: 'REVERSE LAYUP', euro: 'EURO STEP' };
  // v113 (Shine: "360s windmills"): a dunk worth naming gets its name on the board, and one from way out gets its distance
  const dunkName = o => o.kind !== 'dunk' ? '' : o.from >= 3.9 ? 'FREE THROW LINE JAM' : o.fin === 'glide' ? 'FROM ' + Math.round(o.from * 3.28) + ' FEET' : o.show || o.fin === 'tomahawk' || o.fin === 'toma2' ? FIN_TXT[o.fin] : '';
  function flashFor(g, t, o) {
    const nm = n => n ? String(n).toUpperCase() : '';
    if (t === 'release' && (o.src === 'heave' || (o.src === 'logo' && !g.allstar))) playFlash(g, 'shot', o.src === 'logo' ? 'FROM THE LOGO' : 'BEATING THE BUZZER', nm(o.who) + ' · ' + Math.round(o.d * 3.28) + ' FEET', o.team);   // v112
    else if (t === 'release' && g.allstar && o.src === 'logo') playFlash(g, 'shot', Math.round(o.d * 3.28) + ' FEET', nm(o.who), o.team);
    else if (t === 'release') playFlash(g, 'shot', (o.fin && FIN_TXT[o.fin]) || (o.kind === 'dunk' ? 'DUNK ATTEMPT' : o.kind === 'layup' ? 'LAYUP' : o.three ? '3PT SHOT' : 'JUMP SHOT'), nm(o.who) + (o.look ? ' · ' + o.look : ''), o.team);   // v58 how contested it was, v59 the finish
    else if (t === 'badge') badgePop(g, o);   // v119
    else if (t === 'poster') { bigText('POSTERIZED!', 'gold result', 1400); Snd.play('cheer'); }   // v59 (Shine)
    else if (t === 'score' && o.kind !== 'ft') playFlash(g, 'made', (o.poster ? 'POSTERIZED' : o.kind === 'dunk' ? dunkName(o) || 'SLAM' : o.three ? 'SPLASH' : 'GOOD') + ' +' + o.pts, nm(o.who) + (o.poster ? ' ON ' + nm(o.poster) : '') + (o.and1 ? ' · AND ONE' : ''), o.team);
    else if (t === 'score') playFlash(g, 'made', 'FREE THROW +1', nm(o.who), o.team);
    else if (t === 'miss') playFlash(g, 'miss', 'MISS', 'NO GOOD', o.team);
    else if (t === 'rebound') playFlash(g, 'reb', o.loose ? 'LOOSE BALL' : o.off ? 'OFFENSIVE BOARD' : 'REBOUND', nm(o.who), o.team);
    else if (t === 'block') playFlash(g, 'stop', o.how === 'pin' || o.how === 'chase' ? 'CHASE-DOWN BLOCK!' : o.how === 'stands' ? 'INTO THE SEATS!' : o.how === 'spike' ? 'SPIKED!' : 'BLOCKED!', 'BY ' + nm(o.by), o.team);
    else if (t === 'nocall') playFlash(g, 'miss', 'NO CALL', nm(o.who) + ' WANTS A FOUL', o.team);   // v135
    else if (t === 'steal') playFlash(g, 'stop', 'STOLEN!', nm(o.by), o.team);
    else if (t === 'charge') playFlash(g, 'stop', 'CHARGE!', 'DRAWN BY ' + nm(o.by), o.team);
    else if (t === 'foul') playFlash(g, 'foul', o.shots ? `FOUL · ${o.shots} FT${o.shots > 1 ? 'S' : ''}` : 'FOUL', 'ON ' + nm(o.by), null);
    else if (t === 'violation') playFlash(g, 'foul', o.kind === 'off3' ? 'THREE SECONDS' : o.kind === 'def3' ? 'DEFENSIVE 3 SECONDS' : 'SHOT CLOCK', o.kind === 'def3' ? 'TECHNICAL FREE THROW' : o.kind ? nm(o.who) + ' · TURNOVER' : 'VIOLATION', null);   // v59.2
  }
  function liveEvent(g, t, o) {
    if (G !== g || g.ended) return;
    if (g.simEnd) { if (t === 'end') finishLive(g); return; }   // v22: the rest is being simulated, nothing is called out
    if (!g.tut && window.HR && HR.CourtSound) { try { HR.CourtSound.event(t, o); } catch (e) { console.warn('court sound', e); } }
    if (g.mom && g.D) { g.D.event(t, o || {}); g.V.event(t, o || {}); if (!g.momLive) return; }   // v85 while it sims the board does the talking (g.V)
    scene('matchEvent', t, o);
    if (g.tut) {   // v18: the tutorial flashback directs its own moment; only the things you did are called out
      if (t === 'ankles') onCourtCue(g, 'ankles', { side: 'us' });
      try { if (g.tut.event) g.tut.event(t, o || {}); } catch (e) { console.warn('tutorial event', e); }
      return;
    }
    if (g.warm) { warmEvent(g, t, o || {}); return; }
    if (g.prac) { if (pracEvent(g, t, o || {})) return; }
    else if (g.street) {   // v48 the 1v1's own calls
      if (t === 'end') { finishStreet(g); return; }
      if (t === 'check') { cue(g, '', false); const el = $('#cue', ui); if (el) { el.textContent = o.me ? 'CHECK · YOUR BALL' : 'CHECK · ' + String(g.street.first).toUpperCase() + "'S BALL"; el.className = 'cue on' + (o.me ? '' : ' def'); retrigger(el, 'pop'); clearTimeout(g.cueT); g.cueT = setTimeout(() => { if (el.isConnected) el.classList.remove('on'); }, 1500); } Snd.play('tap'); return; }
      if (t === 'stop') { if (o.why === 'stop') playFlash(g, 'stop', o.team === 0 ? 'YOUR BALL' : 'HIS BALL', 'TAKE IT BACK', o.team); return; }
      if (t === 'buzzer' && o.final) { Snd.play(o.team === 0 ? 'cheer' : 'buzzer'); banner(o.team === 0 ? 'GAME!' : 'GAME OVER', (o.team === 0 ? 'You win ' : String(g.street.first) + ' wins ') + g.M.score[o.team] + '-' + g.M.score[1 - o.team]); return; }
      if (t === 'foul') { Snd.play('whistle'); playFlash(g, 'foul', 'FOUL', o.on ? (String(o.on).toUpperCase() + "'S BALL") : '', null); return; }
      if (t === 'violation') { Snd.play('whistle'); playFlash(g, 'foul', 'SHOT CLOCK', 'TURNOVER', null); return; }
      if (t === 'score') {
        try { flashFor(g, t, o || {}); } catch (e) { /* cosmetic */ }
        Snd.play(o.team === 0 ? 'swish' : 'tap');
        if (o.me) { bigText(o.kind === 'dunk' ? 'SLAM! +' + o.pts : o.three ? 'SPLASH! +2' : 'BUCKET! +' + o.pts, 'gold result', 1100); Snd.play('cheer'); }
        else if (o.kind === 'dunk' || o.three) Snd.play('cheer');
        return;
      }
    }
    if (g.allstar) {   // v65 the All-Star Game's line changes and highlights
      if (t === 'subs') { scene('matchSubs', g.M); if (!g.mc) banner('LINE CHANGE', o.list.length + ' NEW ON THE FLOOR'); }
      else if (t === 'oop') { playFlash(g, 'shot', 'ALLEY-OOP', String(o.from).toUpperCase() + ' TO ' + String(o.to).toUpperCase(), o.team); Snd.play('whoosh'); }
      else if (t === 'deep') playFlash(g, 'shot', o.logo ? 'LOGO 3' : 'FROM ' + o.ft + ' FEET', String(o.who).toUpperCase(), o.team);
      if (t === 'subs' || t === 'oop' || t === 'deep') return;
    }
    if (g.mc && mcEvent(g, t, o || {})) return;
    try { flashFor(g, t, o || {}); } catch (e) { /* the call is cosmetic */ }
    const side = o.team === 0 ? 'us' : o.team === 1 ? 'them' : 'q';
    if (t === 'feed') { feed(o.text, side); return; }
    if (t === 'score') {
      if (o.team === 0) Snd.play(o.kind === 'ft' ? 'tap' : 'swish');
      if (o.me && o.kind !== 'ft') { bigText(o.kind === 'dunk' ? (dunkName(o) || 'SLAM') + '! +2' : o.three ? 'SPLASH! +3' : o.and1 ? 'AND ONE!' : 'BUCKET! +' + o.pts, 'gold result', 1100); if (o.three || o.kind === 'dunk') Snd.play('cheer'); }
      else if (o.team === 0 && (o.three || o.kind === 'dunk')) Snd.play('cheer');
      return;
    }
    if (t === 'jump') { Snd.play('whistle'); return; }
    if (t === 'call') { onCourtCue(g, 'call', { name: o.name, side }); return; }
    if (t === 'iso') { onCourtCue(g, 'iso', { side }); return; }
    if (t === 'ankles') { if (o.fall || o.byMe) onCourtCue(g, 'ankles', { side: o.team === 0 ? 'us' : 'them' }); if (o.fall && o.byMe) { bigText('DROPPED', 'gold result ankles', 1400); Snd.play('cheer'); } return; }
    if (t === 'reachteach') return;
    if (t === 'move' && o.me) { if (!o.label) bigText(MOVE_TXT[o.move] || 'MOVE', 'teal', 600); return; }   // v13: circle moves are named beside the circle
    if (t === 'focus') { if (o.on) { cue(g, o.why, o.fresh); if (o.fresh && !g.exh && (g.spd || 1) > 1.3 && o.why !== 'shot' && o.why !== 'board') g.slow = 0.45; } return; }
    if (t === 'steal' && o.me) { bigText('STEAL!', 'teal result', 1000); Snd.play('cheer'); return; }
    if (t === 'block' && o.team === 0) { Snd.play('perfect'); return; }
    if (t === 'foul' || t === 'charge' || t === 'violation') { Snd.play('whistle'); return; }
    if (t === 'buzzer') { Snd.play('buzzer'); return; }
    if (t === 'quarter') { banner(o.quarter > 4 ? 'OVERTIME' : 'QUARTER ' + o.quarter, o.text); return; }
    if (t === 'end') { finishLive(g); return; }
  }
  // v22 (Shine: "make it so i can sim to end games"): the engine plays out the rest of the live game at once, with the
  // AI running your player from here. What you did up to now stays in the box score; the result is booked as usual.
  function simLiveEnd(g) {
    if (!g || !g.live || g.ended || g.simEnd || g.tut) return;
    const M = g.M;
    g.simEnd = true; g.paused = false; g.passing = false;
    if (g.mom) { if (g.D.cur) g.D.finish(); M.handBack(); scene('simView', null); show('', 'game'); }
    try { shUp(null); } catch (e) { /* no thumb down */ }
    closeLiveMeter(g); closeSheet();
    cancelAnimationFrame(g.raf);
    scene('pauseMatch', true);     // the scene stops stepping the engine: this loop does it, as fast as the device allows
    // v132: a game you were only watching is finished by the season simulator, with benches and normal shot shares. The
    // live engine only plays on by itself in the All-Star Game and in your own overtime
    let full = null;
    if (g.exh && !g.allstar && !M.street && !M.done && M.phase !== 'final') {
      const L = exhLeague();
      full = L && simQ('simRestOfGame', L, g.s.my.id, g.s.opp.id, { score: M.score.slice(), quarter: M.quarter, clock: M.clock, qlen: M.qlen, players: M.result().players });
    }
    if (!full) try {
      const me = M.me;
      if (me && me.act && me.act.user && !me.act.rel) { if (me.act.type === 'ft') M.releaseFT(0.8); else M.release(0.8); }   // a shot that was waiting on your thumb goes up
      if (M.user) { M.user.holdShot = false; M.user.holdFT = false; }
      M.autoMe = true;
      // the rest of the game is simmed as a full game: 12-minute quarters (5-minute overtime), whatever length you were playing.
      // The clock keeps its place in the quarter, so 1:30 left of a 3-minute quarter becomes 6:00 left of a 12-minute one.
      if (M.qlen < 720 && (g.exh || !g.s || !g.s.plan || M.quarter > 4)) {   // career games in regulation go to simRestFull instead
        const q0 = M.qlen, inOT = M.quarter > 4, per = inOT ? Math.max(60, Math.round(q0 * 5 / 12)) : q0;
        const done = inOT ? 4 * q0 : (M.quarter - 1) * q0 + (q0 - M.clock);
        M.clock = M.clock * (inOT ? 300 : 720) / per;
        M.qlen = 720;
        // your grade is judged against the minutes the game really had: the part you played plus the full-length rest
        const full = 2880, real = inOT ? 4 * q0 : done + (1 - done / (4 * q0)) * full;
        M.gradeK = clamp(full / Math.max(60, real), 1, 6);
      }
    } catch (e) { console.warn('sim to end', e); }
    $$('.catch, .qbanner, .bigtxt', app).forEach(e => e.remove());
    const ov = document.createElement('div'); ov.className = 'simend';
    ov.innerHTML = `<b>SIMULATING</b><div class="se-sc"><span id="se-us">${M.score[0]}</span><i>-</i><span id="se-them">${M.score[1]}</span></div><small id="se-clk"></small><div class="se-bar"><i id="se-fill"></i></div>`;
    app.appendChild(ov);
    if (!g.exh && g.s && g.s.plan && M.quarter <= 4 && !M.done && M.phase !== 'final') { simRestFull(g, ov); return; }
    if (full) { simRestWatched(g, ov, full); return; }
    const QL = M.qlen || 720, left0 = Math.max(1, (4 - Math.min(4, M.quarter)) * QL + M.clock);
    let ticks = 0;
    const off = () => { ov.remove(); scene('pauseMatch', false); };
    const bail = () => { off(); if (G === g && !g.ended) { cancelAnimationFrame(g.raf); if (g.exh) finishLive(g); else endGame(g, safeSimEnd(g)); } };
    const step = () => {
      if (G !== g || g.ended) { off(); return; }
      const t0 = performance.now();
      try { while (!M.done && !g.ended && performance.now() - t0 < (dbgFast ? 200 : 24)) { for (let i = 0; i < 40 && !M.done; i++) { M.tick(1 / 60); ticks++; } } }
      catch (e) { console.warn('sim to end', e); bail(); return; }
      if (g.ended || M.done) { off(); return; }   // the final buzzer went through liveEvent -> finishLive
      if (ticks > 1500000) { bail(); return; }
      const v = M.view(), left = v.quarter > 4 ? 0 : (4 - v.quarter) * QL + v.clock;
      const u = $('#se-us', ov), t = $('#se-them', ov), c = $('#se-clk', ov), f = $('#se-fill', ov);
      if (u) u.textContent = v.score[0]; if (t) t.textContent = v.score[1];
      if (c) c.textContent = (v.quarter > 4 ? 'OT' + (v.ot > 1 ? v.ot : '') : 'Q' + v.quarter) + ' ' + mmss(v.clock);
      if (f) f.style.width = clamp(100 * (1 - left / left0), 0, 100) + '%';
      g.raf = requestAnimationFrame(step);
    };
    g.raf = requestAnimationFrame(step);
  }
  // Sim to end in a career game: the rest of the game is played out by the season simulator, which plays real 12-minute
  // quarters with a bench, so the final reads like a full game. It picks up at the same quarter and the same point of it:
  // everything done so far stays as it was, and the minutes a short quarter leaves out are filled in (sim.js pickUp).
  function simRestFull(g, ov) {
    const M = g.M, s = g.s, q = clamp(M.quarter, 1, 4), clkEq = clamp(M.clock * 720 / M.qlen, 0, 720);
    const off = () => { ov.remove(); scene('pauseMatch', false); };
    const bail = () => { off(); if (G === g && !g.ended) { cancelAnimationFrame(g.raf); endGame(g, safeSimEnd(g)); } };
    try {
      s.pickUp(M);   // v132 (sim.js)
    } catch (e) { console.warn('sim to end', e); bail(); return; }
    const left0 = Math.max(1, (4 - q) * 720 + clkEq);
    const secs = c => { const m = String(c || '0:00').split(':'); return m.length > 1 ? (+m[0]) * 60 + (+m[1]) : +m[0] || 0; };
    let steps = 0;
    const step = () => {
      if (G !== g || g.ended) { off(); return; }
      try {
        for (let n = 0; n < 2 && !s.done; n++) { if (s.pending) s._autoPick(); else s.next(); steps++; }
        if (steps > 800 && !s.done) s.simToEnd();
      } catch (e) { console.warn('sim to end', e); bail(); return; }
      const u = $('#se-us', ov), t = $('#se-them', ov), c = $('#se-clk', ov), f = $('#se-fill', ov);
      if (u) u.textContent = s.score.us; if (t) t.textContent = s.score.them;
      const left = s.done ? 0 : (4 - s.quarter) * 720 + secs(s.clock);
      if (c) c.textContent = s.done ? 'FINAL' : (s._ot ? 'OT' : 'Q' + s.quarter + ' ' + s.clock);
      if (f) f.style.width = clamp(100 * (1 - left / left0), 0, 100) + '%';
      if (s.done) {
        const done = s.done;
        setTimeout(() => { off(); if (G !== g || g.ended) return; cancelAnimationFrame(g.raf); endGame(g, done && done.result ? done : safeSimEnd(g)); }, dbgFast ? 0 : 450);
        return;
      }
      g.raf = requestAnimationFrame(step);
    };
    g.raf = requestAnimationFrame(step);
  }
  // v132: the final is known (Sim.simRestOfGame); the overlay runs the score and the clock up to it
  function simRestWatched(g, ov, R) {
    const M = g.M, from = M.score.slice(), to = [R.home, R.away], q0 = Math.min(4, M.quarter) - 1 + (M.quarter > 4 ? 1 : 1 - M.clock / M.qlen);
    const T = dbgFast ? 1 : 1100, t0 = performance.now(), off = () => { ov.remove(); scene('pauseMatch', false); };
    const step = () => {
      if (G !== g || g.ended) { off(); return; }
      const f = clamp((performance.now() - t0) / T, 0, 1), at = q0 + (4 - q0) * f, q = Math.min(4, Math.floor(at) + 1);
      $('#se-us', ov).textContent = Math.round(from[0] + (to[0] - from[0]) * f); $('#se-them', ov).textContent = Math.round(from[1] + (to[1] - from[1]) * f);
      $('#se-clk', ov).textContent = f >= 1 ? 'FINAL' : M.quarter > 4 ? 'OT' : 'Q' + q + ' ' + mmss((q - at) * 720);
      $('#se-fill', ov).style.width = 100 * f + '%';
      if (f < 1) { g.raf = requestAnimationFrame(step); return; }
      g.simBox = R; M.score[0] = to[0]; M.score[1] = to[1]; M.ot = R.ot; M.phase = 'final'; M.done = true;
      off(); finishLive(g);
    };
    g.raf = requestAnimationFrame(step);
  }
  // the best three of a side of a watched game: from the finished box score when the rest was simmed, else from the floor
  function exhTop(g, team) {
    const l = g.simBox ? g.simBox.lines[team ? 'away' : 'home'].map(x => ({ name: x.pl.name, line: x })) : g.M.teams[team].p.map(p => ({ name: p.pl.name || p.name, line: p.line }));
    return l.sort((a, b) => b.line.pts - a.line.pts).slice(0, 3);
  }
  function finishLive(g) {
    if (g.ended) return;
    cancelAnimationFrame(g.raf); closeLiveMeter(g);
    if (g.mom) { if (g.D.cur) g.D.finish(); g.M.handBack(); scene('simView', null); }   // the grade reads the whole box line: the computer played most of it
    if (g.allstar) { asGameFinal(g); return; }   // v65
    if (g.exh) { g.ended = true; Snd.play('buzzer'); banner('FINAL', `${g.M.score[0]} - ${g.M.score[1]}`); setTimeout(() => { if (G === g) exhFinal(g); }, dbgFast ? 0 : 1500); return; }
    let done = null;
    try { done = g.M.applyTo(g.s); } catch (e) { console.error('live result', e); }
    if (!done || !done.result) done = safeSimEnd(g);
    endGame(g, done);
  }
  function liveCmd(a) {
    const g = G; if (!g || !g.live || g.ended) return;
    const M = g.M;
    if (a === 'passm' && M.userState() === 'shot') { const i = M.bestPass(); if (i >= 0) livePass(g, i); return; }   // v134 up in the air there is no time for a list: the open man
    if (a === 'passm') { g.passing = true; g.padKey = null; return; }
    if (a === 'back') { g.passing = false; g.padKey = null; return; }
    if (a.startsWith('pass:')) { g.passing = false; M.command('pass', +a.slice(5)); g.padKey = null; return; }
    if (a === 'call') { if (M.command('call')) toast('Calling for it', 'good'); return; }
    if (a === 'cut') { if (M.command('cut')) toast('Cutting', 'good'); return; }
    if (a === 'press') { if (M.command('press')) { g.padKey = null; toast(M.user.tight ? 'Up in his jersey' : 'Giving him room', 'good'); } return; }
    M.command(a);
  }
  // ------------------------------------------------------------------ v11.1 EXHIBITION (Shine: put any two teams against each other and watch)
  // Uses your career's league when you have one, otherwise a throwaway league that is never saved.
  let exhLg = null, exhPick = null;
  function exhLeague() {
    if (state && state.league) return state;
    if (!exhLg) { try { exhLg = sim('newCareer', { name: 'Exhibition', noSave: true }); } catch (e) { exhLg = null; } }
    return exhLg;
  }
  function goExh() {
    const L = exhLeague(); if (!L || !L.league) { toast('No teams available', 'bad'); return; }
    const T = L.league.teams;
    if (!exhPick || !T.some(t => t.id === exhPick.a) || !T.some(t => t.id === exhPick.b)) exhPick = { a: T[0].id, b: T[1].id, slot: 'a' };
    G = null; setMode('hub');
    renderExh();
  }
  function renderExh() {
    const L = exhLeague(), T = L.league.teams, A = T.find(t => t.id === exhPick.a), B = T.find(t => t.id === exhPick.b);
    const slot = (k, t, lab) => `<button class="exh-slot ${exhPick.slot === k ? 'on' : ''}" data-act="exhSlot" data-arg="${k}" style="--tc:${t.primary}">
        <small>${lab}</small>${logo(t, 'lg')}<b>${esc(t.abbr)}</b><span>${esc(t.city)} ${esc(t.name)}</span></button>`;
    show(`<div class="exh">
        <div class="exh-h">EXHIBITION</div>
        <p class="exh-sub">Pick two teams and watch them play a full game.</p>
        <div class="exh-vs">${slot('a', A, 'HOME')}<div class="exh-x">VS</div>${slot('b', B, 'AWAY')}</div>
        <div class="exh-tip">Picking the <b>${exhPick.slot === 'a' ? 'HOME' : 'AWAY'}</b> team</div>
        <div class="exh-grid">${T.map(t => `<button class="exh-t ${t.id === exhPick.a ? 'a' : t.id === exhPick.b ? 'b' : ''}" data-act="exhTeam" data-arg="${esc(t.id)}" style="--tc:${t.primary}">${logo(t)}<b>${esc(t.abbr)}</b><small>${Math.round(t.rating || 0)}</small></button>`).join('')}</div>
        <div class="exh-btns"><button class="btn" data-act="exhBack">BACK</button><button class="btn" data-act="qlen" id="b-qlen">${qlenMin()}M Q</button><button class="btn gold grow" data-act="exhGo">TIP OFF</button></div>
      </div>`, 'exh-scr');
  }
  function startExh() {
    const L = exhLeague(); let s = null;
    try { s = sim('exhibition', L, exhPick.a, exhPick.b); } catch (e) { console.warn(e); }
    if (!s) { toast('Pick two different teams', 'bad'); return; }
    G = { s, exh: true, speed: store.get('hr_speed') === '2' ? 2 : 1, ended: false, paused: false, feed: [] };
    G.skipP = new Promise(r => { G.skipR = r; });
    setMode('game');
    const look = (state && state.player && state.player.look) || (draft && draft.look) || {};
    scene('setCamMode', camMode());
    scene('onCue', (type, c) => onCourtCue(G, type, c));
    scene('setScene', 'arena', { look, kit: kitOf(s.my, 0), oppKit: kitOf(s.opp, 0), team: s.my, opp: s.opp, lineups: s.lineups });
    if (!startLive(G)) { G = null; toast('Exhibition needs the 3D court (WebGL)', 'bad'); goExh(); return; }
    Snd.play('whistle');
  }
  function exhFinal(g) {
    if (g.attend) return attendFinal(g);
    if (g.cmWatch != null && !g.cmDone) { g.cmDone = 1; if (!simQ('cmWatched', state, g.cmWatch, g.M.score[0], g.M.score[1], g.simBox && g.simBox.box)) toast('That game was already played', 'bad'); }   // v66: it counts
    const M = g.M, s = g.s, sc = M.score, top = team => exhTop(g, team);
    const tm = (t, v, win) => `<div class="pg-team ${win ? 'win' : ''}">${logo(t, 'lg')}<b style="--tc:${t.primary}">${esc(t.abbr)}</b><span class="pg-sc">${v}</span></div>`;
    const lines = (team, t) => `<div class="exh-box"><div class="exh-bh" style="--tc:${t.primary}">${esc(t.abbr)}</div>${top(team).map(p => `<div class="exh-bl"><b>${esc(p.name)}</b><span>${p.line.pts} PTS · ${p.line.reb} REB · ${p.line.ast} AST</span></div>`).join('')}</div>`;
    show(`<div class="post"><div class="pg-head">FINAL${M.ot ? ' / OT' : ''}</div>
        <div class="card pg-score">${tm(s.my, sc[0], sc[0] > sc[1])}<div class="pg-dash">-</div>${tm(s.opp, sc[1], sc[1] > sc[0])}</div>
        <div class="card">${lines(0, s.my)}${lines(1, s.opp)}</div>
        ${g.cmWatch != null ? '<div class="row2 pg-btns"><button class="btn big gold" data-act="exhDone">BACK TO THE LEAGUE</button></div>' : '<div class="row2 pg-btns"><button class="btn teal" data-act="exhAgain">NEW MATCHUP</button><button class="btn big gold" data-act="exhDone">DONE</button></div>'}
      </div>`, 'game post-scr');
    Snd.play('cheer');
  }
  function attendFinal(g) {   // v46: the game you watched from courtside is over: its score is the real result
    const r = attendFinish(g, false) || {}, M = g.M, s = g.s, sc = M.score;
    const tm = (t, v, win) => `<div class="pg-team ${win ? 'win' : ''}">${logo(t, 'lg')}<b style="--tc:${t.primary}">${esc(t.abbr)}</b><span class="pg-sc">${v}</span></div>`;
    const top = team => exhTop(g, team);
    const lines = (team, t) => `<div class="exh-box"><div class="exh-bh" style="--tc:${t.primary}">${esc(t.abbr)}</div>${top(team).map(p => `<div class="exh-bl"><b>${esc(p.name)}</b><span>${p.line.pts} PTS · ${p.line.reb} REB · ${p.line.ast} AST</span></div>`).join('')}</div>`;
    const chips = (r.fx || []).map(c => `<i class="tag ${c.v >= 0 ? 'teal' : 'coral'}">${esc(c.t)}</i>`).join(' ');
    show(`<div class="post"><div class="pg-head">FINAL · YOU WERE COURTSIDE</div>
        <div class="card pg-score">${tm(s.my, sc[0], sc[0] > sc[1])}<div class="pg-dash">-</div>${tm(s.opp, sc[1], sc[1] > sc[0])}</div>
        <div class="card">${lines(0, s.my)}${lines(1, s.opp)}</div>
        ${chips ? `<div class="card center" style="flex-direction:row;flex-wrap:wrap;justify-content:center;gap:6px">${chips}</div>` : ''}
        <button class="btn big gold" data-act="exhDone">BACK HOME</button>
      </div>`, 'game post-scr');
    Snd.play('cheer');
  }
  function leaveExh() {
    if (G && G.attend && !G.attend.done) { attendFinish(G, true); toast('You left early. The game went on without you.', ''); }
    if (G && G.live) { cancelAnimationFrame(G.raf); scene('stopMatch'); }
    G = null;
    if (state && state.player) goHub('today'); else goTitle();
  }
  // ------------------------------------------------------------------ v65 (Shine): ALL-STAR WEEKEND
  // Halfway through the season the TODAY tab becomes the weekend: Saturday's three-point contest (played on the arena
  // floor, rack to rack: watch every shooter, jump to one, or skip to the end; shoot it yourself if you're in it) and
  // Sunday's All-Star Game (a live game where nobody guards until the end; you play it if you were picked).
  const asView = () => simQ('allStarView', state);
  const asDue = () => !!(state && state.player && simQ('allStarDue', state));
  function asHost() { const T = (state && state.league && state.league.teams) || []; return T.length ? T[(state.season * 7 + 3) % T.length] : myTeam(); }
  function asCard() {
    const V = asView(); if (!V) return '';
    const C = V.contest, Gm = V.game, s0 = V.sides[0], s1 = V.sides[1];
    const chip = (k) => `<span class="as-chip" style="--kc:${k.kit.primary}">${esc(k.name)}</span>`;
    const myRole = V.mineAS ? (V.sides.some(s => s.players.some(p => p.me && p.starter)) ? 'YOU START' : 'YOU COME OFF THE BENCH') : 'YOU WEREN\'T PICKED';
    const cTxt = C ? `<b class="as-win">🏆 ${esc(C.winner === 'me' ? 'YOU WIN IT!' : (C.winnerName || '').toUpperCase())}</b>` : `<small>${V.field.length} shooters${V.mine3 ? ' · <b class="g">YOU\'RE IN IT</b>' : ''}</small>`;
    const matchup = `${chip(s0)} vs ${chip(s1)}`;
    const gTxt = Gm ? `<b class="as-win">${esc(V.sides[Gm.win].name)} ${Math.max(Gm.score[0], Gm.score[1])}-${Math.min(Gm.score[0], Gm.score[1])}</b><small>MVP ${esc(Gm.mvp ? Gm.mvp.name : '-')}</small>` : `<small>${matchup}${isCm() ? '' : ` · <b class="${V.mineAS ? 'g' : 'dim'}">${myRole}</b>`}</small>`;
    return `<div class="card as-card">
        <div class="as-h"><i>★</i><div><b>ALL-STAR WEEKEND</b><small>SEASON ${V.season} · THE SEASON STOPS FOR THE BREAK</small></div><i>★</i></div>
        <div class="as-ev ${C ? 'done' : ''}"><div class="as-day">SAT</div><div class="as-what"><b>THREE-POINT CONTEST</b>${cTxt}</div>
          ${C ? '' : `<div class="as-btns"><button class="btn gold" data-act="asC">${V.mine3 ? 'SHOOT' : 'WATCH'}</button><button class="btn sm" data-act="asCSim">SIM</button></div>`}</div>
        <div class="as-ev ${Gm ? 'done' : C ? '' : 'lock'}"><div class="as-day">SUN</div><div class="as-what"><b>ALL-STAR GAME</b>${gTxt}</div>
          ${Gm ? '' : `<div class="as-btns"><button class="btn ${C ? 'coral' : 'off'}" data-act="asG" ${C ? '' : 'disabled'}>${V.mineAS ? 'PLAY' : 'WATCH'}</button><button class="btn sm ${C ? '' : 'off'}" data-act="asGSim" ${C ? '' : 'disabled'}>SIM</button></div>`}</div>
        <div class="row2"><button class="btn sm" data-act="asRos">ROSTERS</button><button class="btn sm" data-act="asField">3PT FIELD</button></div>
        ${isCm() ? (C ? '' : '<p class="dim sm center">Finish the contest to unlock the All-Star Game.</p>') : C && Gm ? '' : '<p class="dim sm center">The next game is after the weekend. Energy +30 when the break is over.</p>'}
      </div>`;
  }
  function asRosters() {
    const V = asView(); if (!V) return;
    const row = p => `<div class="as-pr ${p.me ? 'me' : ''}"><img class="pf" src="${portraitURL(p.look, kitOf(p.team, p.number))}" alt=""><b>${esc(p.me ? 'YOU' : String(p.name).replace(/^(\S)\S*\s+(?=\S)/, '$1. '))}</b><small>${esc(p.pos)} · ${esc(p.team ? p.team.abbr : '')}</small><em>${p.ovr}</em>${p.starter ? '<i class="tag gold">S</i>' : ''}</div>`;
    modal({ title: 'ALL-STAR ROSTERS', cls: 'as-ros', html: `<div class="as-cols">${V.sides.map(s => `<div class="as-col" style="--kc:${s.kit.primary}"><div class="as-colh">${esc(s.name)}${s.captain ? '<small>CAPTAIN\'S PICKS</small>' : ''}</div>${s.players.map(row).join('')}</div>`).join('')}</div>` });
  }
  function asFieldList() {
    const V = asView(); if (!V) return;
    modal({ title: 'THREE-POINT CONTEST', cls: 'as-ros', html: `<div class="m-body">Five racks around the arc, corner to corner: four balls worth 1 and a money ball worth 2 on each, one rack of money balls, two deep balls worth 3. 70 seconds. The top three shoot the final.</div><div class="as-col">${V.field.map(p => `<div class="as-pr ${p.me ? 'me' : ''}"><img class="pf" src="${portraitURL(p.look, kitOf(p.team, p.number))}" alt=""><b>${esc(p.me ? 'YOU' : p.name)}</b><small>${esc(p.team ? p.team.abbr : '')}</small><em>3PT ${p.three}</em></div>`).join('')}</div>` });
  }
  function asBack() { if (CT) { CT.ended = true; CT = null; } document.body.classList.remove('tp-on'); scene('stopMatch'); G = null; goHub('today'); }

  // ---- Saturday: the three-point contest on the arena floor
  let CT = null;
  function startContest() {
    const field = simQ('allStarContestField', state) || [];
    if (field.length < 2 || !window.HR.Contest) { toast('The contest needs the 3D court', 'bad'); return; }
    const early = [];   // the first shooter's turn is announced while the contest is still being built
    const C = new window.HR.Contest({ field, onEvent: (t, o) => { if (CT && CT.C === C) csEvent(t, o); else early.push([t, o]); } });
    const ent = p => ({ id: p.id, name: p.e.name, number: p.e.number, pos: p.e.pos, look: p.e.look, isMe: p.isMe, kit: p.e.team ? { primary: p.e.team.primary, secondary: p.e.team.secondary } : null });
    const host = asHost();
    G = null; setMode('game');   // v65: this wakes the 3D court, which the hub's house had put to sleep
    const look = state.player.look;
    scene('setCamMode', camMode());
    scene('setScene', 'arena', { look, kit: myKit(), oppKit: kitOf(host, 0), team: host, opp: host, lineups: { us: C.teams[0].p.map(ent), them: C.teams[1].p.map(ent) } });
    CT = { C, ended: false, last: performance.now(), judge: null, asked: {}, s: {} };
    if (!scene('startMatch', C)) { CT = null; toast('The contest needs the 3D court (WebGL)', 'bad'); goHub('today'); return; }
    scene('setMatchSpeed', 1); document.body.classList.add('tp-on');
    csRender();
    Snd.play('whistle'); banner('THREE-POINT CONTEST', 'ALL-STAR SATURDAY');
    early.forEach(e => { if (e[0] === 'turn') csEvent(e[0], Object.assign({}, e[1], { early: true })); });
    const ct = CT, loop = () => { if (CT !== ct || ct.ended) return; csTick(); ct.raf = requestAnimationFrame(loop); };
    ct.raf = requestAnimationFrame(loop);
  }
  function csRender() {
    show(`<div class="tp-bug"><div class="tp-r" id="tp-round">FIRST ROUND</div><div class="tp-who"><b id="tp-who">-</b><small id="tp-st"></small></div><div class="tp-clk" id="tp-clk">70</div><div class="tp-pts"><b id="tp-pts">0</b><small>PTS</small></div></div>
      <div class="tp-racks" id="tp-racks"></div>
      <div class="pflash" id="pflash"></div>
      <div class="tp-meter" id="tp-meter"><i class="tp-mz" id="tp-mz"></i><i class="tp-mf" id="tp-mf"></i><b id="tp-mj"></b></div>
      <div class="tp-panel" id="tp-panel">
        <div class="tp-tab" id="tp-tab"></div>
        <div class="tp-ctl" id="tp-ctl"></div>
      </div>`, 'game tp-scr');
    CT.key = null; csPanel();
  }
  const csBall = b => `<i class="${b.deep ? 'dp ' : ''}${b.money ? 'mn ' : ''}${b.r === 'm' ? 'm' : b.r === 'x' ? 'x' : ''}"></i>`;
  function csTick() {
    const ct = CT, C = ct.C, v = C.view();
    const set = (id, t) => { const el = $('#' + id, ui); if (el && el.textContent !== String(t)) el.textContent = t; };
    set('tp-round', v.round); set('tp-who', v.who ? (v.me ? 'YOU' : v.who.toUpperCase()) : v.done ? 'CONTEST OVER' : '');
    set('tp-st', v.st === 'move' ? 'TO THE ' + v.station : v.st === 'intro' ? (v.k + 1) + ' OF ' + v.n + ' · ' + (v.money >= 0 ? 'MONEY RACK ' + (v.money + 1) : '') : v.station);
    set('tp-clk', v.who ? (v.clock < 10 ? v.clock.toFixed(1) : Math.ceil(v.clock)) : '');
    set('tp-pts', v.pts);
    const ck = $('#tp-clk', ui); if (ck) ck.classList.toggle('low', !!v.who && v.clock < 10 && v.st !== 'intro');
    const rk = $('#tp-racks', ui);
    if (rk) { const h = v.racks.map(r => `<span class="${r.now ? 'now' : ''}">${r.balls.map(csBall).join('')}</span>`).join(''); if (rk.dataset.h !== h) { rk.dataset.h = h; rk.innerHTML = h; } }
    // the meter beside the SHOOT button when it's you
    const mt = C.meter(), me = $('#tp-meter', ui);
    if (me) {
      me.classList.toggle('on', !!mt);
      if (mt) {
        const H = 1.35, z = $('#tp-mz', me), f = $('#tp-mf', me);
        if (z) { z.style.bottom = (mt.green[0] / H * 100) + '%'; z.style.height = ((mt.green[1] - mt.green[0]) / H * 100) + '%'; }
        if (f) f.style.height = (Math.min(H, mt.fill) / H * 100) + '%';
        me.classList.toggle('ready', !!mt.ready);
      }
    }
    const key = (v.pending ? 'p' : '') + (v.done ? 'd' : '') + v.round + v.k + (v.me ? 'm' : '') + C.rounds.length;
    if (ct.key !== key) { ct.key = key; csPanel(); }
    const tb = $('#tp-tab', ui); if (tb && performance.now() - (ct.tabT || 0) > 400) { ct.tabT = performance.now(); csTable(tb); }
    if (v.done && !ct.saved) { ct.saved = true; csDone(); }
  }
  function csTable(el) {
    const C = CT.C, R = C.table(), r = R[R.length - 1], cur = C.cur(), first = R[0];
    const h = `<div class="tp-th">${esc(r.name)}${R.length > 1 ? `<small>FIRST ROUND: ${first.rows.slice().sort((a, b) => b.pts - a.pts).map(x => esc((x.me ? 'YOU' : x.who.split(' ').pop()) + ' ' + x.pts)).join(' · ')}</small>` : ''}</div>` +
      r.rows.map(x => { const fut = !cur.done && x.k > cur.k; return `<button class="tp-row ${x.now ? 'now' : ''} ${x.me ? 'me' : ''} ${x.done ? 'dn' : ''}" ${fut ? `data-act="csTo" data-arg="${x.k}"` : 'disabled'}><b>${esc(x.me ? 'YOU' : x.who)}</b><em>${x.done || x.now ? x.pts : '-'}</em><small>${x.now ? 'SHOOTING' : x.done ? x.made + '/' + x.att : fut ? 'SKIP TO ▸' : ''}</small></button>`; }).join('');
    if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
  }
  function csPanel() {
    const ct = CT, C = ct.C, v = C.view(), el = $('#tp-ctl', ui); if (!el) return;
    if (v.done) { el.innerHTML = ''; return; }
    if (v.pending) {
      el.innerHTML = `<div class="tp-next"><b>${esc(v.pending.name)}</b><small>${esc(v.pending.who.join(' · '))}</small></div><button class="btn big gold" data-act="csNext">START ${esc(v.pending.name)}</button><button class="btn sm coral" data-act="csEnd">SKIP TO END</button>`;
      return;
    }
    el.innerHTML = (v.me ? `<button class="btn big gold tp-shoot" data-cs="shoot">SHOOT<small>HOLD · LET GO AT THE TOP</small></button>` : '') +
      `<div class="tp-btns"><button class="btn sm" data-act="csSkip">${v.me ? 'SIM MY TURN' : 'NEXT SHOOTER'}</button><button class="btn sm ${ct.fast ? 'gold' : ''}" data-act="csFast">${ct.fast ? '2X' : '1X'}</button><button class="btn sm coral" data-act="csEnd">SKIP TO END</button></div>`;
  }
  function csEvent(t, o) {
    const ct = CT; if (!ct || ct.ended) return;
    const C = ct.C;
    if (t === 'make') { scene('matchEvent', 'score', { team: 0, three: true, kind: 'jumper', pts: o.pts }); Snd.play('swish'); if (o.money || o.deep) Snd.play('cheer'); playFlash(ct, 'made', (o.deep ? 'DEEP BALL' : o.money ? 'MONEY BALL' : 'SPLASH') + ' +' + o.pts, o.total + ' PTS', null); return; }
    if (t === 'miss') { scene('matchEvent', 'miss', { team: 0 }); return; }
    if (t === 'timing') { const lab = o.green ? 'GREEN!' : Math.abs(o.t - 1) < 0.2 ? 'GOOD' : o.early ? 'EARLY' : 'LATE'; bigText(lab, (o.green ? 'gold' : Math.abs(o.t - 1) < 0.2 ? 'teal' : 'coral') + ' judge', 600); Snd.play(o.green ? 'perfect' : 'tap'); if (o.green) flash('#3ddc5a'); return; }
    if (t === 'turn') {
      if (!o.early) banner(o.me ? 'YOUR TURN' : String(o.who).toUpperCase(), o.round + ' · SHOOTER ' + (o.k + 1) + ' OF ' + o.n);
      if (o.me && !ct.asked[o.round]) {
        ct.asked[o.round] = 1; scene('pauseMatch', true);
        setTimeout(() => modal({ title: 'PICK YOUR MONEY RACK', cancel: false, html: `<div class="m-body">Every ball on that rack is worth 2. Left corner is your first rack, right corner your last.</div><div class="pick-grid tp-mr">${['LEFT CORNER', 'LEFT WING', 'TOP OF THE KEY', 'RIGHT WING', 'RIGHT CORNER'].map((n, i) => `<button class="btn pick" data-pick="${i}"><b>${i + 1}</b><span>${n}</span></button>`).join('')}</div>`, buttons: [] })
          .then(r => { if (CT !== ct) return; C.setMoney(o.id, r == null ? 4 : +r); scene('pauseMatch', false); }), 300);
      }
      return;
    }
    if (t === 'go') { Snd.play('whistle'); return; }
    if (t === 'buzzer') { Snd.play('buzzer'); return; }
    if (t === 'turnEnd') { banner((o.me ? 'YOU' : String(o.who).toUpperCase()) + ': ' + o.pts, o.made + ' OF ' + o.att); if (o.me) Snd.play(o.pts >= 20 ? 'cheer' : 'tap'); return; }
    if (t === 'champion') { Snd.play('cheer'); banner(o.me ? 'YOU WIN THE CONTEST!' : String(o.who).toUpperCase() + ' WINS!', o.pts + ' IN THE FINAL'); return; }
  }
  function csDone() {
    const ct = CT, C = ct.C, R = C.result();
    simQ('allStarContestDone', state, R); save();
    setTimeout(() => {
      if (CT !== ct) return;
      const rows = r => r.rows.slice().sort((a, b) => b.pts - a.pts).map(x => `<div class="as-pr ${x.id === 'me' ? 'me' : ''} ${x.id === R.winner && r === R.rounds[R.rounds.length - 1] ? 'win' : ''}"><b>${esc(x.id === 'me' ? 'YOU' : x.name)}</b><small>${x.made}/${x.att}</small><em>${x.pts}</em></div>`).join('');
      show(`<div class="post"><div class="pg-head">THREE-POINT CONTEST</div>
          <div class="card center as-champ"><small>CHAMPION</small><b>${esc(R.winner === 'me' ? 'YOU' : R.winnerName || '')}</b></div>
          ${R.rounds.slice().reverse().map(r => `<div class="sec">${esc(r.name)}</div><div class="card as-col">${rows(r)}</div>`).join('')}
          <button class="btn big gold" data-act="asBack">BACK TO THE WEEKEND</button></div>`, 'game post-scr');
    }, dbgFast ? 0 : 2600);
  }
  function csHold(e, on) {
    const ct = CT; if (!ct || ct.ended) return;
    if (on) {
      const b = e.target.closest && e.target.closest('[data-cs="shoot"]'); if (!b) return;
      e.preventDefault(); ct.pid = e.pointerId; b.classList.add('held'); ct.C.hold(true);
    } else {
      if (ct.pid == null || (e && e.pointerId !== ct.pid)) return;
      ct.pid = null; $$('[data-cs="shoot"]', ui).forEach(x => x.classList.remove('held')); ct.C.hold(false);
    }
  }
  function csSkip(k) {
    const ct = CT; if (!ct) return;
    const C = ct.C;
    if (k === 'next') C.skipTurn(); else if (k === 'end') { C.skipToEnd(); } else C.skipTo(+k);
    ct.key = null; scene('pauseMatch', false);
  }
  function csEndAsk() {
    const ct = CT; if (!ct) return;
    const C = ct.C, me = C.me, r = C.cur(), left = me && !C.done && (r.res[me.id] ? !r.res[me.id].done : C.rounds.length < 2);
    if (!left) { csSkip('end'); return; }
    modal({ title: 'SKIP TO THE END?', body: 'Your own turn will be simulated too.', buttons: [{ label: 'NO', value: false }, { label: 'SKIP', value: true, cls: 'coral' }] }).then(v => { if (v && CT === ct) csSkip('end'); });
  }

  // ---- Sunday: the All-Star Game, a live game with both benches
  function startASGame() {
    let s = null;
    try { s = sim('allStarGame', state); } catch (e) { console.warn(e); }
    if (!s) { toast('No All-Star Game this year', 'bad'); return; }
    G = { s, exh: true, allstar: true, mine: !!s.mine, speed: 1, ended: false, paused: false, feed: [] };
    G.skipP = new Promise(r => { G.skipR = r; });
    setMode('game');   // v65: wakes the 3D court
    scene('setCamMode', camMode());
    scene('onCue', (type, c) => onCourtCue(G, type, c));
    scene('setScene', 'arena', { look: state.player.look, kit: kitOf(s.my, state.player.number), oppKit: kitOf(s.opp, 0), team: asHost(), opp: s.opp, lineups: s.lineups });
    if (!startLive(G)) { G = null; toast('The All-Star Game needs the 3D court (WebGL)', 'bad'); goHub('today'); return; }
    Snd.play('whistle'); banner('ALL-STAR GAME', `${s.my.abbr} VS ${s.opp.abbr}`);
  }
  function asGameFinal(g) {
    if (g.ended) return; g.ended = true;
    cancelAnimationFrame(g.raf); closeLiveMeter(g);
    const M = g.M, r = M.result(), s = g.s;
    const res = { score: [M.score[0], M.score[1]], live: true, lines: r.players.map(p => ({ id: p.isMe ? 'me' : p.id, side: p.team, pts: p.line.pts, reb: p.line.reb, ast: p.line.ast })) };
    const Gm = simQ('allStarGameDone', state, res); save();
    Snd.play('buzzer'); banner('FINAL', `${M.score[0]} - ${M.score[1]}`);
    setTimeout(() => {
      if (G !== g) return;
      const tm = (t, v, win) => `<div class="pg-team ${win ? 'win' : ''}"><b style="--tc:${t.primary}">${esc(t.abbr)}</b><span class="pg-sc">${v}</span></div>`;
      const top = team => r.players.filter(p => p.team === team).sort((a, b) => b.line.pts - a.line.pts).slice(0, 4);
      const lines = (team, t) => `<div class="exh-box"><div class="exh-bh" style="--tc:${t.primary}">${esc(t.abbr)}</div>${top(team).map(p => `<div class="exh-bl"><b>${esc(p.isMe ? 'YOU' : p.pl.name)}</b><span>${p.line.pts} PTS · ${p.line.reb} REB · ${p.line.ast} AST · ${p.line.tpm}/${p.line.tpa} 3PT</span></div>`).join('')}</div>`;
      const mvp = Gm && Gm.mvp;
      show(`<div class="post"><div class="pg-head">ALL-STAR GAME · FINAL${M.ot ? ' / OT' : ''}</div>
          <div class="card pg-score">${tm(s.my, M.score[0], M.score[0] > M.score[1])}<div class="pg-dash">-</div>${tm(s.opp, M.score[1], M.score[1] > M.score[0])}</div>
          ${mvp ? `<div class="card center as-champ"><small>ALL-STAR MVP</small><b>${esc(mvp.id === 'me' ? 'YOU' : mvp.name)}</b><span>${mvp.pts} PTS · ${mvp.reb} REB · ${mvp.ast} AST</span></div>` : ''}
          ${Gm && Gm.xp ? `<div class="card center"><b class="g">+${Gm.xp} XP</b></div>` : ''}
          <div class="card">${lines(0, s.my)}${lines(1, s.opp)}</div>
          <button class="btn big gold" data-act="asBack">BACK HOME</button></div>`, 'game post-scr');
      Snd.play('cheer');
    }, dbgFast ? 0 : 1500);
  }
  // whoever has the ball: name, archetype and his three best attributes (bottom right of the court)
  const SHORT_AT = { layup: 'LAYUP', dunk: 'DUNK', inside: 'INSIDE', mid: 'MID', three: '3PT', ft: 'FT', dribble: 'HANDLE', pass: 'PASS', reb: 'REB', perD: 'PER D', intD: 'INT D', steal: 'STEAL', block: 'BLOCK' };
  function handlerCard(g, p) {
    const el = $('#bhc', ui); if (!el) return;
    if (!p) { el.classList.remove('on'); return; }
    const pl = p.pl || {}, a = p.isMe && state && state.player ? state.player.attrs : (pl.attrs || {});
    const arch = p.isMe && state && state.player && state.player.archetype ? state.player.archetype.name : pl.archetype && typeof pl.archetype === 'object' ? pl.archetype.name : (pl.archetype || '');
    const t = p.team === 0 ? g.s.my : g.s.opp;
    const keys = AK().filter(k => a[k] != null).sort((x, y) => a[y] - a[x]).slice(0, 3);
    const nm = p.isMe ? 'YOU' : (pl.last || String(pl.name || p.name || '').split(' ').slice(-1)[0]);
    el.style.setProperty('--tc', t.primary);
    el.innerHTML = `<div class="bh-top"><i>${esc(String(pl.number != null ? pl.number : ''))}</i><b>${esc(nm)}</b><small>${esc(pl.pos || '')}</small></div>
      ${arch ? `<div class="bh-arch">${esc(arch)}</div>` : ''}
      <div class="bh-at">${keys.map(k => `<span><em>${esc(SHORT_AT[k] || ALAB(k))}</em><b>${Math.round(a[k])}</b></span>`).join('')}</div>`;
    el.classList.add('on'); retrigger(el, 'swap');
  }
  // contract v10: camera choice (behind the ball handler / classic sideline) and the on-court cues of the bring-up
  const camMode = () => store.get('hr_cam') === 'side' ? 'side' : 'behind';
  const CUE_TXT = { ankles: 'DROPPED', push: 'FAST BREAK', press: 'FULL-COURT PRESS', iso: 'ISO', feed: 'POST ENTRY', foul: 'AND THE FOUL' };
  function onCourtCue(g, type, c) {
    if (!g || G !== g || g.ended) return;
    if (type === 'release') { if (g.onRelease) { const f = g.onRelease; g.onRelease = null; f(); } return; }
    let t = type === 'call' ? String(c.name || 'Motion').toUpperCase() : CUE_TXT[type];
    if (type === 'feed' && c.name === 'Elbow') t = 'ELBOW ENTRY';
    if (!t || dbgFast) return;
    const side = c.side === 'them' ? 'them' : 'us', tm = side === 'us' ? g.s.my : g.s.opp;
    const el = document.createElement('div');
    el.className = 'callchip ' + side + (type === 'call' ? ' sig' : '') + (type === 'iso' ? ' iso' : '') + (g.live ? ' top' : '');
    el.style.setProperty('--tc', (tm && tm.primary) || '#ff5a4e');
    el.innerHTML = `<b>${esc(tm && tm.abbr || '')}</b><span>${type === 'call' ? '<i class="hand"></i>' : ''}${esc(t)}</span>`;
    $$('.callchip', app).forEach(x => x.remove());
    app.appendChild(el); setTimeout(() => el.remove(), 1500 / (g.speed || 1));
  }
  function starters(list, t) {
    if (!Array.isArray(list) || !list.length) return '';
    return `<div class="lu-side"><img class="logo xs" src="${logoURL(t)}" alt="">${list.slice(0, 5).map(p => `<span class="${p.isMe ? 'me' : ''} ${p.superstar ? 'sup' : ''}">${p.superstar ? glyph('crown', '#ffd23f') : p.star ? glyph('star', '#ffd23f') : ''}${esc(p.isMe ? 'YOU' : (p.last || String(p.name || '').split(' ').slice(-1)[0] || '?'))}</span>`).join('')}</div>`;
  }
  function renderGame() {
    const s = G.s, my = s.my, op = s.opp, p = state.player;
    const ab = t => `<span class="sb-abbr" style="background:${t.primary};color:${onColor(t.primary)}">${esc(t.abbr)}</span>`;
    const lu = s.lineups || {};
    show(`<div class="sb"><div class="sb-side">${ab(my)}<b class="sb-score" id="sc-us">${s.score.us}</b></div>
        <div class="sb-mid"><b id="sb-q">Q${s.quarter}</b><span id="sb-clock">${esc(s.clock)}</span></div>
        <div class="sb-side r"><b class="sb-score" id="sc-them">${s.score.them}</b>${ab(op)}</div></div>
      ${lu.us && lu.them ? `<div class="lineups" id="lineups"><div class="lu-h">STARTING FIVES</div>${starters(lu.us, my)}${starters(lu.them, op)}</div>` : ''}
      <div class="gpanel">
        <div class="feed" id="feed">${s.scout && s.scout.them ? `<div class="fl q">${esc(`${op.abbr}: ${s.scout.them.line}`)}</div>` : ''}${s.scout && s.scout.us ? `<div class="fl q">${esc(`${my.abbr}: ${s.scout.us.line}`)}</div>` : ''}<div class="fl q">${esc(s.home ? `${my.abbr} host the ${op.city} ${op.name}` : `${my.abbr} visit the ${op.city} ${op.name}`)}</div></div>
        <div class="myline"><img class="pf" src="${portraitURL(p.look, myKit())}" alt=""><div class="ml-grid" id="ml"></div></div>
        <div class="gctl">
          <button class="btn sm" data-act="speed" id="b-speed">${G.speed}X</button>
          <button class="btn sm ${camMode() === 'behind' ? 'teal' : ''}" data-act="cam" id="b-cam" aria-label="Camera">CAM</button>
          <button class="btn sm ibtn" data-act="mute" aria-label="Sound">${glyph(Snd.muted ? 'mute' : 'sound')}</button>
          <button class="btn sm coral grow" data-act="skip">SKIP ${glyph('skip')}</button>
        </div>
      </div>
      <div class="sheet" id="sheet"></div>`, 'game');
    if (G.speed === 2) { const b = $('#b-speed', ui); if (b) b.classList.add('gold'); }
    setLine(s.myLine);
    setTimeout(() => { const l = $('#lineups', ui); if (l) l.classList.add('out'); }, dbgFast ? 0 : 3400);
  }
  function setLine(l) {
    l = l || {}; const el = $('#ml', ui); if (!el) return;
    const cells = [['PTS', l.pts || 0], ['REB', l.reb || 0], ['AST', l.ast || 0], ['STL', l.stl || 0], ['BLK', l.blk || 0]];
    const old = el.dataset.v ? JSON.parse(el.dataset.v) : null;
    el.innerHTML = cells.map(([k, v], i) => `<div class="mlc ${old && String(old[i]) !== String(v) ? 'bump' : ''}"><b>${v}</b><small>${k}</small></div>`).join('');
    el.dataset.v = JSON.stringify(cells.map(c => c[1]));
  }
  function setBoard(ev) {
    if (!G) return;
    const sc = ev.score || G.s.score, q = ev.quarter || G.s.quarter, clk = ev.clock || G.s.clock;
    [['#sc-us', sc.us], ['#sc-them', sc.them]].forEach(([id, v]) => {
      const el = $(id, ui); if (!el || el.textContent === String(v)) return;
      el.textContent = v; retrigger(el, 'bump');
    });
    const qe = $('#sb-q', ui), ce = $('#sb-clock', ui);
    if (qe) qe.textContent = (q > 4 ? 'OT' : 'Q' + q); if (ce && clk) ce.textContent = clk;
  }
  function feed(text, side) {
    const el = $('#feed', ui); if (!el || !text) return;
    const col = side === 'us' ? G.s.my.primary : side === 'them' ? G.s.opp.primary : '';
    const d = document.createElement('div'); d.className = 'fl new ' + (side || '');
    d.innerHTML = (col ? `<i style="background:${col}"></i>` : '') + esc(text);
    el.insertBefore(d, el.firstChild);
    $$('.fl', el).forEach((n, i) => { if (i > 0) n.classList.remove('new'); if (i > 4) n.remove(); });
  }
  // wait helpers that end early when the player taps Skip, and hold while a dialog is open
  function gwait(g, ms) { return Promise.race([sleep(dbgFast ? 10 : ms / g.speed), g.skipP]); }
  // capMs: at 2x, quick AI plays move on without waiting for the whole animation (the next playAction takes over)
  function anim(g, name, minMs, capMs, feat) {
    let o = g.speed > 1 ? { speed: g.speed } : undefined;
    if (feat) { o = Object.assign(o || {}, { feat }); capMs = null; }   // v10: a full trip (bring-up + finish) plays out
    const p = Promise.resolve(scene('playAction', name, o)).catch(() => {});
    const cap = dbgFast ? 30 : (capMs && g.speed > 1) ? capMs : feat ? 9000 / g.speed : 4000;
    return Promise.race([Promise.all([p, sleep(dbgFast ? 0 : (minMs || 0) / g.speed)]), sleep(cap), g.skipP]);
  }
  async function holdIfPaused(g) { while (g.paused && G === g) await sleep(100); }

  async function runGame(g) {
    while (G === g && !g.ended) {
      await holdIfPaused(g);
      if (G !== g) return;
      if (g.skip) { endGame(g, safeSimEnd(g)); return; }
      let ev;
      try { ev = g.s.next(); } catch (e) { console.error('session.next', e); ev = safeSimEnd(g); }
      if (!ev) ev = safeSimEnd(g);
      if (ev.type === 'play') {
        // v10: with a bring-up on screen, the result lands when the shot goes up (not before the ball crosses half court)
        const land = () => { setBoard(ev); feed(ev.text, ev.side); if (ev.side === 'us' && ev.points) Snd.play('swish'); };
        const feat = ev.feat && ev.feat.bring && !dbgFast ? ev.feat : null;
        if (feat) g.onRelease = land; else land();
        await anim(g, ev.anim, 900, 600, feat);
        if (g.onRelease === land) { g.onRelease = null; land(); }
      } else if (ev.type === 'quarter') {
        setBoard({ quarter: ev.quarter }); feed(ev.text, 'q'); Snd.play('buzzer');
        banner(ev.quarter > 4 ? 'OVERTIME' : 'QUARTER ' + ev.quarter, ev.text);
        await gwait(g, 1600);
      } else if (ev.type === 'moment') {
        if (!Array.isArray(ev.options) || !ev.options.length) continue;
        await doMoment(g, ev);
      } else if (ev.type === 'end') {
        endGame(g, ev); return;
      }
    }
  }
  function safeSimEnd(g) {
    try { const e = g.s.simToEnd(); if (e && e.result) return e; } catch (err) { console.error('simToEnd', err); }
    return { type: 'end', result: { us: g.s.score.us, them: g.s.score.them, win: g.s.score.us > g.s.score.them, myLine: g.s.myLine, grade: '-', xp: 0, coins: 0, fame: 0, mvp: false, text: '' } };
  }
  function banner(title, sub) {
    const b = document.createElement('div'); b.className = 'qbanner';
    b.innerHTML = `<b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    app.appendChild(b); setTimeout(() => b.remove(), dbgFast ? 50 : 1700);
  }
  const isFT = ev => !!ev.ft || /^(ft|free.?throw|foul)/i.test(ev.kind || '') || (ev.options || []).length > 0 && ev.options.every(o => /^ft/i.test(o.id || '') || /free throw/i.test(o.label || ''));
  async function doMoment(g, ev) {
    const ft = isFT(ev);
    g.cur = ev;
    setBoard(ev);
    const fp = scene('setFocus', ft ? 'offense' : ev.kind === 'defense' ? 'defense' : 'offense', !ft && ev.bring ? { bring: ev.bring } : undefined);
    // v10: watch the trip up the floor first; the choices open once the ball gets where the moment happens
    if (!ft && ev.bring && fp && fp.then && !dbgFast) {
      await Promise.race([fp, sleep(6000), g.skipP]);
      if (G !== g) return;
    }
    Snd.play(ft ? 'whistle' : 'alert');
    const opt = await openChoices(g, ev, ft);
    if (G !== g) return;
    let timing = null;
    if (opt.timing) {
      let m = null;
      try { m = g.s.meter(opt.id); } catch (e) { console.warn('meter', e); }
      m = Object.assign({ zoneStart: 0.45, zoneWidth: 0.2, perfectWidth: 0.05, speed: 1 }, m || {});
      timing = await runMeter(g, ev, opt, m, ft);
    }
    closeSheet();
    let r;
    try { r = g.s.choose(opt.id, timing); } catch (e) { console.error('choose', e); }
    r = r || { success: false, points: 0, text: '', anim: 'miss' };
    g.cur = null;
    feed(r.text, 'me');
    await anim(g, r.anim || (r.success ? 'make2' : 'miss'), ft ? 500 : 700);
    if (G !== g) return;
    resultFlash(r, ft);
    setBoard(r); setLine(r.myLine || g.s.myLine);
    await gwait(g, ft ? 800 : 1000);
    scene('setFocus', 'neutral');
  }
  function openChoices(g, ev, ft) {
    return new Promise(res => {
      const sh = $('#sheet', ui); if (!sh) { res(ev.options[0]); return; }
      const off = ev.kind !== 'defense', n = ev.options.length;
      const shots = ft ? clamp(+ev.shots || 0, 0, 3) : 0;
      const m = shots ? null : /(\d)\s*(?:of|\/)\s*(\d)/i.exec(ev.text || '');
      const dots = shots ? `<span class="ft-dots balls">${Array.from({ length: shots }, () => `<img src="${ballURL()}" alt="">`).join('')}</span>`
        : m ? `<span class="ft-dots">${Array.from({ length: +m[2] }, (_, i) => `<i class="${i < +m[1] - 1 ? 'done' : i === +m[1] - 1 ? 'cur' : ''}"></i>`).join('')}</span>` : '';
      const tag = ft ? `<span class="tag gold">${shots > 1 ? shots + ' FREE THROWS' : 'FREE THROW'}${m ? ` ${m[1]} OF ${m[2]}` : ''}</span>`
        : `<span class="tag ${off ? 'coral' : 'teal'}">${off ? 'YOUR BALL' : 'DEFENSE'}</span>`;
      const clutch = ev.clutch ? '<span class="tag coral clutch">CLUTCH</span>' : '';
      sh.className = 'sheet' + (ft ? ' ft' : '');
      sh.innerHTML = `<div class="sh-head">${tag}${clutch}${dots}<span class="sh-clock">Q${ev.quarter || g.s.quarter} · ${esc(ev.clock || g.s.clock)}</span></div>
        <div class="sh-text">${esc(ev.text)}</div>
        <div class="opts n${n} ${n >= 5 ? 'many' : ''}">${ev.options.map((o, i) => `<button class="btn opt ${ft ? 'f' : off ? '' : 'd'}" data-act="opt" data-arg="${i}">
          <span class="o-lab">${esc(o.label)}</span><span class="o-sub">${o.timing ? '<i class="tm"></i>' : ''}${esc(o.sub || '')}</span></button>`).join('')}</div>`;
      g.pick = i => { g.pick = null; res(ev.options[i] || ev.options[0]); };
      requestAnimationFrame(() => sh.classList.add('open'));
    });
  }
  function closeSheet() { const sh = $('#sheet', ui); if (sh) sh.classList.remove('open'); }
  // v57.1 the curved meter's shape: a centre line (a cubic from the point at the bottom to the tip at the top right) with
  // a width that grows toward the tip; meterSeg(a, b) is the outline of the stretch from a to b (0 bottom .. 1 tip)
  const MTR = (() => {
    const P = [[13, 101], [2, 62], [6, 22], [31, 6]], N = 48, pts = [];
    const bz = (t, i) => { const u = 1 - t; return u * u * u * P[0][i] + 3 * u * u * t * P[1][i] + 3 * u * t * t * P[2][i] + t * t * t * P[3][i]; };
    for (let k = 0; k <= N; k++) {
      const t = k / N, x = bz(t, 0), y = bz(t, 1), t2 = Math.min(1, t + 0.001), t1 = Math.max(0, t - 0.001);
      let dx = bz(t2, 0) - bz(t1, 0), dy = bz(t2, 1) - bz(t1, 1); const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const hw = 0.6 + 4.6 * Math.pow(t, 1.6);
      pts.push({ x, y, nx: -dy, ny: dx, hw });
    }
    return { pts, N };
  })();
  function meterSeg(a, b) {
    const { pts, N } = MTR, i0 = Math.max(0, Math.floor(a * N)), i1 = Math.min(N, Math.ceil(b * N)); if (i1 <= i0) return '';
    const L = [], R = [];
    for (let i = i0; i <= i1; i++) { const p = pts[i]; L.push((p.x + p.nx * p.hw).toFixed(2) + ' ' + (p.y + p.ny * p.hw).toFixed(2)); R.push((p.x - p.nx * p.hw).toFixed(2) + ' ' + (p.y - p.ny * p.hw).toFixed(2)); }
    const e = pts[i1], cap = i1 === N ? `A ${e.hw.toFixed(2)} ${e.hw.toFixed(2)} 0 0 1 ` : 'L ';   // the tip is round
    return 'M ' + L.join(' L ') + ' ' + cap + R.reverse().join(' L ') + ' Z';
  }
  // v57 the live meter: in the green is a green (1); just either side is slightly early / late (about as good as an
  // average release); further out is early / late
  function greenTiming(pos, m) {
    // v86: the game moves in steps, so a green thinner than one step is read as one step wide (there is always a moment that hits it)
    const slack = Math.max(0, (m.step || 0) - m.zoneWidth) / 2, lo = m.zoneStart - slack, hi = m.zoneStart + m.zoneWidth + slack, band = Math.max(0.06, m.zoneWidth);
    if (pos >= lo && pos <= hi) return { v: 1, label: 'GREEN!', cls: 'green' };
    const early = pos < lo, d = early ? lo - pos : pos - hi;
    if (d <= band) return { v: 0.92 - 0.3 * d / band, label: early ? 'SLIGHTLY EARLY' : 'SLIGHTLY LATE', cls: 'teal' };
    return { v: Math.max(0, 0.55 * (1 - (d - band) / 0.3)), label: early ? 'EARLY' : 'LATE', cls: 'coral' };
  }
  function timingOf(pos, m) {
    const c = m.zoneStart + m.zoneWidth / 2, d = Math.abs(pos - c), hz = m.zoneWidth / 2, hp = Math.min(hz, m.perfectWidth / 2);
    if (d <= hp) return { v: 1, label: 'PERFECT!', cls: 'gold' };
    if (d <= hz) return { v: 1 - 0.3 * (d - hp) / Math.max(1e-6, hz - hp), label: 'GOOD', cls: 'teal' };
    return { v: Math.max(0, 0.6 * (1 - (d - hz) / 0.25)), label: pos < c ? 'EARLY' : 'LATE', cls: 'coral' };
  }
  function runMeter(g, ev, opt, m, ft) {
    return new Promise(res => {
      const sh = $('#sheet', ui), off = ev.kind !== 'defense';
      const c = m.zoneStart + m.zoneWidth / 2;
      sh.innerHTML = `<div class="sh-head"><span class="tag ${ft ? 'gold' : off ? 'coral' : 'teal'}">${esc(ft ? (+ev.shots > 1 ? ev.shots + ' FREE THROWS' : 'FREE THROW') : opt.label)}</span><span class="sh-clock">${esc(opt.sub || '')}</span></div>
        <div class="meter-tip">${ft ? 'Deep breath. Stop the marker in the <b>green</b>, <i>gold</i> is nothing but net.' : 'Stop the marker in the <b>green</b>. <i>Gold</i> is perfect.'}</div>
        <div class="meter ${ft ? 'ft' : ''}" id="meter"><div class="mz" style="left:${m.zoneStart * 100}%;width:${m.zoneWidth * 100}%"></div>
          <div class="mp" style="left:${(c - m.perfectWidth / 2) * 100}%;width:${m.perfectWidth * 100}%"></div><div class="mk" id="mk"></div></div>
        <div class="meter-hint" id="mhint"><span class="blink">TAP ANYWHERE TO ${ft ? 'SHOOT' : off ? 'SHOOT' : 'REACT'}</span></div>`;
      const bar = $('#meter', sh), mk = $('#mk', sh), W = () => bar.clientWidth;
      const catcher = document.createElement('div'); catcher.className = 'catch'; app.appendChild(catcher);
      let pos = 0, dir = 1, last = performance.now(), raf = 0, done = false;
      const t0 = performance.now(), speed = Math.max(0.2, +m.speed || 1);
      const loop = now => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        pos += dir * speed * dt;
        if (pos > 1) { pos = 2 - pos; dir = -1; } else if (pos < 0) { pos = -pos; dir = 1; }
        mk.style.transform = `translateX(${pos * W()}px)`;
        raf = requestAnimationFrame(loop);
      };
      const stop = e => {
        if (done) return;
        if (e && performance.now() - t0 < 180) return; // ignore a stray double tap
        if (e) e.preventDefault();
        done = true; cancelAnimationFrame(raf); clearTimeout(timer); catcher.remove(); g.meterStop = null;
        const t = timingOf(pos, m);
        mk.classList.add('hit');
        $('#mhint', sh).innerHTML = `<b class="judge ${t.cls}">${t.label}</b>`;
        bigText(t.label, t.cls + ' judge', 900);
        Snd.play(t.v >= 1 ? 'perfect' : t.v >= 0.7 ? 'tap' : 'bad');
        if (t.v >= 1) flash('#ffd23f');
        setTimeout(() => res(Math.round(t.v * 1000) / 1000), dbgFast ? 0 : 550);
      };
      catcher.addEventListener('pointerdown', stop);
      const timer = setTimeout(() => stop(null), 9000);
      g.meterStop = stop;
      raf = requestAnimationFrame(loop);
    });
  }
  const RESULT = {
    make3: ['SPLASH!', 'gold', 2], make2: ['BUCKET!', 'gold', 0], dunk: ['SLAM!', 'gold', 2], layup: ['AND IN!', 'gold', 0],
    miss: ['MISS', 'coral', 0], block_by_opp: ['BLOCKED', 'coral', 1], assist: ['DIME!', 'teal', 0], turnover: ['TURNOVER', 'coral', 0],
    steal: ['STEAL!', 'teal', 2], block: ['REJECTED!', 'teal', 2], stop: ['STOP!', 'teal', 0], scored_on: ['SCORED ON', 'coral', 0], rebound: ['BOARD!', 'teal', 0],
    ft_make: ['FREE THROW', 'gold', 0], ft_miss: ['CLANK', 'coral', 0], foul: ['FOUL!', 'gold', 1], and1: ['AND ONE!', 'gold', 2],
  };
  function resultFlash(r, ft) {
    let d = RESULT[r.anim] || [r.success ? 'NICE!' : 'NO GOOD', r.success ? 'teal' : 'coral', 0];
    let label = null;
    if (ft) {
      const made = r.made != null ? +r.made : (r.points || 0), shots = +r.shots || 0;
      d = made <= 0 ? ['CLANK', 'coral', 0] : shots > 1 && made === shots ? ['NOTHING BUT NET', 'gold', 2] : ['FREE THROW', made === shots || !shots ? 'gold' : 'teal', 0];
      label = shots > 1 ? `${d[0]} ${made}/${shots}` : d[0] + (made > 0 ? ' +' + made : '');
      if (shots > 1 && made > 0 && made < shots) label = `${made}/${shots} AT THE LINE`;
    }
    bigText(label || d[0] + (r.points > 0 ? ' +' + r.points : ''), d[1] + ' result' + (ft ? ' ftres' : ''), 1300);
    if (r.success) { Snd.play(r.points ? 'swish' : 'coin'); if (d[2] === 2) Snd.play('cheer'); } else Snd.play('bad');
    if (d[2]) { shake(d[2] === 2); flash(d[1] === 'coral' ? '#ff5a4e' : '#ffffff'); }
  }
  function endGame(g, ev) {
    if (g.ended) return;
    g.ended = true; g.skipR && g.skipR();
    if (g.mom && g.D) { g.momSum = g.D.summary(); scene('simView', null); document.body.classList.remove('mom-on'); }
    closeSheet(); $$('.catch', app).forEach(c => c.remove());
    const r = ev.result || {};
    setBoard({ score: { us: r.us, them: r.them } });
    Snd.play('buzzer'); scene('setFocus', 'neutral');
    banner('FINAL', `${r.us} - ${r.them}`);
    setTimeout(() => { if (G === g) renderPost(g, r); }, dbgFast ? 0 : 1300);
  }
  // v14 (Shine): your defence beyond steals and blocks, on the final screen (live games only; it is part of the grade)
  function defLine(l) {
    const st = l.dstop || 0, fa = l.dfga || 0, fm = l.dfgm || 0, bt = l.dbeat || 0;
    if (!(st || fa || bt)) return '';
    const cell = (k, v) => `<div><b>${v}</b><small>${k}</small></div>`;
    return `<div class="card pg-def"><small class="pg-def-h">ON DEFENSE</small>${cell('STOPS', st)}${cell('SHOTS CONTESTED', fa)}${cell('MADE ON YOU', fm)}${cell('BEATEN', bt)}</div>`;
  }
  function renderPost(g, r) {
    const s = g.s, l = r.myLine || s.myLine || {}, lv = sim('level', state) || {};
    const lastRegular = Sim().seasonReady(state);
    const lvUp = g.lv0 != null && lv.level > g.lv0;
    const tm = (t, sc, win) => `<div class="pg-team ${win ? 'win' : ''}">${logo(t, 'lg')}<b style="--tc:${t.primary}">${esc(t.abbr)}</b><span class="pg-sc" data-count="${sc}">${sc}</span></div>`;
    const cell = (k, v) => `<div><b>${v}</b><small>${k}</small></div>`;
    const root = show(`<div class="post">
        <div class="pg-head">FINAL</div>
        <div class="card pg-score">${tm(s.my, r.us, r.win)}<div class="pg-dash">-</div>${tm(s.opp, r.them, !r.win)}
          <div class="stamp ${r.win ? 'w' : 'l'}">${r.win ? 'WIN' : 'LOSS'}</div></div>
        <div class="card pg-me">
          <div class="pg-grade" style="--gc:${gradeColor(r.grade || '')}"><small>GRADE</small><b>${esc(r.grade || '-')}</b></div>
          <div class="pg-box">${cell('PTS', l.pts || 0)}${cell('REB', l.reb || 0)}${cell('AST', l.ast || 0)}${cell('STL', l.stl || 0)}${cell('BLK', l.blk || 0)}${cell('FG', `${l.fgm || 0}/${l.fga || 0}`)}${cell('3PT', `${l.tpm || 0}/${l.tpa || 0}`)}${l.fta != null ? cell('FT', `${l.ftm || 0}/${l.fta || 0}`) : cell('FG%', l.fga ? Math.round(100 * l.fgm / l.fga) : 0)}</div>
        </div>
        ${r.mvp ? `<div class="mvp">${ico('star')} PLAYER OF THE GAME ${ico('star')}</div>` : ''}
        ${g.momSum ? HR.Moments.card(g.momSum, esc) : ''}${defLine(l)}${g.momSum ? '' : tgCard(s.tg)}
        ${r.text ? `<p class="pg-text">${esc(r.text)}</p>` : ''}
        <div class="card rewards">
          <div>${ico('xp')}<b data-count="${r.xp || 0}" data-fmt="plus">+${r.xp || 0}</b><small>XP</small></div>
          <div>${ico('cash')}<b data-count="${pgEarn(r)}" data-fmt="usdplus">+${esc(usdS(pgEarn(r)))}</b><small>BONUSES · HELD</small></div>
          <div>${ico('star')}<b data-count="${r.fame || 0}" data-fmt="plus">+${r.fame || 0}</b><small>FAME</small></div>
        </div>
        ${r.endorse && r.endorse.dollars ? `<div class="pg-en">${ico('cash', 'sm')} +${esc(usdS(r.endorse.dollars))} FROM ${r.endorse.n === 1 ? 'YOUR ENDORSEMENT' : r.endorse.n + ' ENDORSEMENTS'}</div>` : ''}
        <p class="pg-held">Salary, bonuses and endorsement money are paid at the end of the season.</p>
        ${mindHTML(r.mind)}
        ${lvUp ? `<div class="lvup">LEVEL UP! LV ${lv.level} <small>+${Math.max(0, state.player.skillPoints - g.sp0)} SKILL POINTS</small></div>` : ''}
        <div class="row2 pg-btns">${r.box != null ? `<button class="btn teal bxb" data-act="box" data-arg="${r.box}">BOX SCORE</button>` : ''}<button class="btn big gold" data-act="${lastRegular ? 'endSeason' : 'continue'}">${lastRegular ? 'END SEASON?' : 'CONTINUE'}</button></div>
      </div>`, 'game post-scr');
    if (r.win) { Snd.play('cheer'); scene('setPose', 'celebrate'); }
    if (lvUp) setTimeout(() => { Snd.play('perfect'); flash('#ffd23f'); }, 900);
    root.scrollTop = 0;
  }
  function leaveGame() {
    const a0 = G && G.a0, career = !!(G && !G.exh && !G.tut && !G.street && !G.allstar && !G.attend);
    if (G && G.live) { cancelAnimationFrame(G.raf); scene('stopMatch'); }
    G = null;
    const go0 = () => { if (pendingShow()) playAwards(); else if (sim('seasonOver', state)) goOffseason(); else { goHub('today'); archCheck(a0); } };
    // v78 after your second game the best player on the team stops at your locker (tour.js), then the day goes on
    const go = () => { if (Tr() && career && !pendingShow() && !sim('seasonOver', state)) { try { Tr().afterGame(go0, { career }); return; } catch (e) { console.warn('tour', e); } } go0(); };
    if (enWaiting()) enPlay(go); else go();   // v31: a company at the door, after the final buzzer and the Fallout
  }

  // ------------------------------------------------------------------ DYNAMITE (v21): the nightly studio show
  // dynamite.js writes the episodes and keeps the desk's memory in the save; studio.js + dynshow.js put them on the air.
  const Dyn = () => (window.HR && window.HR.Dynamite) || null, DynShow = () => (window.HR && window.HR.DynShow) || null;
  const dynAuto = () => store.get('hr_dyn') !== '0';     // play the shows by themselves around every game
  let dynBusy = false;
  function dynStatus() { try { return Dyn() && state && state.player ? Dyn().status(state) : null; } catch (e) { console.warn('dynamite', e); return null; } }
  // the desk makes its picks for tonight whether or not you tune in, so the debrief always has something to settle
  function dynPrep() {
    try {
      const D = Dyn(); if (!D || !state || state.phase === 'offseason') return;
      const k0 = state.dyn && state.dyn.epPre && state.dyn.epPre.key;
      D.prepare(state);
      const k1 = state.dyn && state.dyn.epPre && state.dyn.epPre.key;
      if (k1 !== k0) save();
    } catch (e) { console.warn('dynamite', e); }
  }
  function playDyn(kind, then) {
    const D = Dyn(), SH = DynShow(), done = () => { if (then) then(); };
    let ep = null;
    try { ep = D && SH ? (kind === 'league' ? D.league(state) : kind === 'post' ? D.post(state) : D.pre(state)) : null; } catch (e) { console.warn('dynamite', e); }
    if (!ep || dynBusy) { done(); return; }
    dynBusy = true; save();
    $$('.modal-bg', app).forEach(m => m.remove());
    scene('sleep', true);
    const end = () => {
      if (!dynBusy) return; dynBusy = false;
      try { if (kind === 'league') state.dyn.seen.desk = ep.key; else D.markSeen(state, kind); save(); } catch (e) { console.warn('dynamite', e); }
      scene('sleep', false); done();
      if (!document.body.classList.contains('mode-game')) music('menu');   // v23: back on the menus
    };
    // v23: TIP-OFF EDITION opens with its own dramatic sting; the menu music steps out for the show
    { const M = Mus(); music(null); if (M && kind === 'pre') M.sting('tipoff'); }
    try { SH.play(ep, { Snd, host: app, fast: dbgFast }).then(end, end); } catch (e) { console.warn('dynamite', e); end(); }
  }
  // PLAY GAME: TIP-OFF EDITION runs first when tonight's show hasn't been watched
  function playGate() {
    if (dynBusy) return;
    const p = state && state.player, st = dynAuto() && p && p.energy >= 25 && sim('nextGame', state) ? dynStatus() : null;
    if (st && st.preKey && !st.preSeen) { Snd.play('tap'); playDyn('pre', startGame); } else startGame();
  }
  // CONTINUE after the final buzzer: THE FALLOUT runs before the locker room (or the offseason)
  function leaveGate() {
    if (dynBusy) return;
    const st = dynAuto() && G && !G.tut && !G.exh ? dynStatus() : null;
    if (st && st.hasPost && !st.postSeen) playDyn('post', leaveGame); else leaveGame();
  }
  function dynWatch(kind) {
    if (dynBusy) return;
    Snd.play('tap');
    playDyn(kind, () => {
      if (ui && $('#hub-body', ui)) renderTab(true);
      else if (kind === 'league') {
        const button = $('.league-desk button', ui);
        if (button) { button.textContent = 'REWATCH HTV'; button.classList.remove('coral'); }
      }
    });
  }
  function dynToggle() { store.set('hr_dyn', dynAuto() ? '0' : '1'); Snd.play('tap'); renderTab(true); toast(dynAuto() ? 'Dynamite airs before and after your games' : 'Dynamite only airs when you tap WATCH', 'good'); }
  function dynFace(w, mood) { try { return DynShow() && DynShow().face ? DynShow().face(w, mood) : ''; } catch (e) { return ''; } }
  // ------------------------------------------------------------------ v31 ENDORSEMENTS (Shine): shoe deals and local companies
  // endorse.js keeps the offers, deals and memory in the save; endorseui.js plays the door-knock reveal, the negotiation and
  // the BUSINESS screen. Nothing interrupts a game: whatever is waiting plays after the final buzzer, or from the TODAY card.
  const En = () => (window.HR && window.HR.Endorse) || null, EnUI = () => (window.HR && window.HR.EndorseUI) || null;
  let enBusy = false;
  function enCtx() {
    const p = state.player;
    return { app, Snd, st: state, fast: dbgFast, toast, me: { look: p.look, kit: myKit(), name: p.name },
      act: (id, a, arg) => { const r = En().act(state, id, a, arg); save(); return r; }, offer: id => En().offer(state, id), view: () => En().view(state),
      pending: () => En().pending(state), promo: a => { const r = En().promoAct(state, a); save(); return r; }, onChange: () => { try { renderTop(); } catch (e) { /* not on the hub */ } } };
  }
  function enWaiting() { try { return !!(En() && EnUI() && state && state.player && En().status(state).pending); } catch (e) { console.warn('endorse', e); return false; } }
  function enPlay(then) {
    if (enBusy || !enWaiting()) { if (then) then(); return; }
    enBusy = true; $$('.modal-bg', app).forEach(m => m.remove());
    music(null); scene('sleep', true);
    const done = () => { enBusy = false; scene('sleep', false); save(); twSync(); if (then) then(); else if (state && $('#hub-body', ui)) { music('menu'); refreshHub(); } };
    try { EnUI().play(enCtx()).then(done, e => { console.warn('endorse', e); done(); }); } catch (e) { console.warn('endorse', e); done(); }
  }
  function openBiz() {
    if (!En() || !EnUI() || !state) return;
    Snd.play('tap');
    EnUI().business(enCtx()).then(() => { save(); twSync(); if ($('#hub-body', ui)) refreshHub(); });
  }
  function enCard() {
    if (!En() || !EnUI() || !state) return '';
    let V = null; try { V = En().view(state); } catch (e) { console.warn('endorse', e); return ''; }
    const L = EnUI().coLogo;
    const sh = V.shoe;
    return `<button class="card en-hub" data-act="biz">${sh ? L(sh.co, 44) : '<span style="font-size:30px">👟</span>'}<div><small>BUSINESS · ENDORSEMENTS</small><b>${sh ? esc(sh.co.name) + (sh.sig ? ' · ' + esc(sh.sig.short) : '') : 'No shoe deal yet'}</b><span>${sh ? En().money(sh.amt) + ' a year · ' : ''}${V.deals.filter(d => d.kind === 'local').length} local deal${V.deals.filter(d => d.kind === 'local').length === 1 ? '' : 's'} · ${V.offers.length} on the table · ${esc(V.buzzWord)}</span></div><i>OPEN ›</i></button>`;
  }
  // ------------------------------------------------------------------ v29 TWEETER (Shine): the league's social media app
  const TwUI = () => (window.HR && window.HR.TweeterUI) || null;
  function twSync() { try { const T = window.HR && window.HR.Tweeter; if (T && state && T.sync(state)) save(); } catch (e) { console.warn('tweeter', e); } }
  // v77 (Shine: "the tweeter symbol on the top right being a phone symbol"): the button is your phone; the commissioner,
  // who has no player and no love life, still gets Tweeter alone
  const Ph = () => (!isCm() && window.HR && window.HR.Phone) || null;
  const phN = () => { const n = Ph() ? Ph().badge(state) : TwUI() ? TwUI().badge(state) : 0; return n ? `<b>${n > 99 ? '99+' : n}</b>` : ''; };
  function twBtn(cls) {
    if (!TwUI() || !state) return '';
    return Ph() ? `<button class="tw-btn ph-btn ${cls || ''}" data-act="phone" aria-label="Open your phone">${phN()}</button>`
      : `<button class="tw-btn ${cls || ''}" data-act="tw" aria-label="Open Tweeter">${phN()}</button>`;
  }
  function twBadges() { $$('.tw-btn', app).forEach(b => { b.innerHTML = phN(); }); }
  function openTweeter(profile, then) {
    const U = TwUI(); if (!U || !state) return;
    U.open(state, { save, muted: Snd.muted, profile: profile || null, onClose: () => { twBadges(); if (then) then(); if (document.body.classList.contains('mode-hub') && !page) renderTab(true); } });
  }
  function leagueDeskCard() {
    const D = Dyn();
    if (!D || !DynShow() || pendingShow()) return '';
    const ep = D.league(state);
    if (!ep) return '';
    const seen = state.dyn.seen.desk === ep.key;
    const faces = D.SEATS.map(w => `<img alt="" src="${dynFace(w, 'smile')}">`).join('');
    return `<div class="card dyn-card league-desk">
      <div class="dyn-hd"><b>DYNAMITE</b><span>${esc(ep.sub)}<br>${ep.result ? 'SEASON ' + state.season : 'AFTER GAME ' + ep.night}</span></div>
      <p class="dyn-line">${esc(ep.head.title)}<small>${esc(ep.head.line)}</small></p>
      <div class="desk-controls"><div>${faces}</div>
        <button class="btn sm ${seen ? '' : 'coral'}" data-act="dynWatch" data-arg="league">${seen ? 'REWATCH' : 'WATCH'} HTV</button></div>
    </div>`;
  }
  function dynCard() {
    const st = dynStatus(), D = Dyn(); if (!st || !D || !DynShow()) return '';
    let pre = null, post = null;
    try { pre = st.preKey ? D.pre(state) : null; } catch (e) { console.warn('dynamite', e); }
    try { post = st.hasPost ? D.post(state) : null; } catch (e) { console.warn('dynamite', e); }
    if (!pre && !post) return '';
    const lead = (pre && !st.preSeen) || !post ? pre : post, hd = (lead && lead.head) || {}, on = dynAuto();
    const order = D.SEATS || ['tone', 'deac', 'tripp', 'duke'], recs = {}; st.records.forEach(r => { recs[r.who] = r; });
    const best = st.records[0] && (st.records[0].w + st.records[0].l) > 0 ? st.records[0].who : null;
    const cell = w => { const r = recs[w] || { w: 0, l: 0 }, c = D.CAST[w] || {}, cone = st.cone === w, f = dynFace(w, cone ? 'mad' : best === w ? 'smile' : 'flat');
      return `<div class="dyn-rec ${cone ? 'cone' : ''}" style="--ac:${c.color || '#fff'}">${f ? `<img src="${f}" alt="">` : ''}<small>${esc((c.name || w).split(' ').pop())}</small><b>${r.w}-${r.l}</b></div>`; };
    const foot = st.cone ? `${esc((D.CAST[st.cone] || {}).name || '')} lost the last bet and wears the cone on the next show.` : best && st.episodes > 2 ? `${esc((D.CAST[best] || {}).name || '')} has the best pick record on the desk.` : 'Four analysts follow your season. They pick every game and remember who was wrong.';
    return `<div class="sec">ON TV TONIGHT</div><div class="card dyn-card">
        <div class="dyn-hd"><b>DYNAMITE</b><span>ON HTV<br>${esc(lead && lead.sub || '')}</span><button class="dyn-tog ${on ? 'on' : ''}" data-act="dynTog" aria-pressed="${on}">AUTO-PLAY ${on ? 'ON' : 'OFF'}</button></div>
        <p class="dyn-line">${esc(hd.title || 'The desk is live')}${hd.line ? `<small>${esc(hd.line)}</small>` : ''}</p>
        <div class="dyn-btns">${pre ? `<button class="btn ${st.preSeen ? '' : 'coral new'}" data-act="dynWatch" data-arg="pre">${st.preSeen ? 'REWATCH TIP-OFF' : 'WATCH TIP-OFF'}</button>` : ''}${post ? `<button class="btn ${st.postSeen ? '' : 'gold new'}" data-act="dynWatch" data-arg="post">${st.postSeen ? 'REWATCH FALLOUT' : 'WATCH THE FALLOUT'}</button>` : ''}</div>
        <div class="dyn-recs">${order.map(cell).join('')}</div>
        <p class="dyn-foot">${foot}</p>
      </div>`;
  }

  // ------------------------------------------------------------------ OFFSEASON
  function goOffseason(step) {
    if (isCm()) { renderCm(true); return; }
    G = null; setMode('office');
    { const M = Mn(); if (M && state) { try { if (M.payday(state)) save(); } catch (e) { console.warn('payday', e); } } }   // v35: the season's pay lands
    scene('setScene', 'office', sceneOpts()); scene('setPose', 'idle');
    if (!offCache || offCache.season !== state.season) {
      let sum = null, offers = [];
      try { sum = sim('seasonSummary', state); } catch (e) { console.warn(e); }
      try { offers = sim('offers', state) || []; } catch (e) { console.warn(e); }
      offCache = { season: state.season, sum: sum || {}, offers };
    }
    if (step === 'offers' || step === 'office') { if (FOc()) renderOffice(); else renderOffers(); } else renderSummary();
  }
  function renderSummary() {
    const s = offCache.sum, l = s.line || {};
    const champs = /champ/i.test(s.playoffs || '');
    twSync();
    show(`${twBtn('float')}<div class="off-top"><span class="tag gold">OFFSEASON</span><span class="tag">SEASON ${s.season || state.season}</span></div>
      <div class="off-body">
        <div class="card sum">
          <div class="sum-res ${champs ? 'champ' : ''}">${ico('trophy', 'lg')}<b>${esc(s.playoffs || 'Season over')}</b></div>
          <div class="sum-rec"><div><b>${esc(s.record || '-')}</b><small>RECORD</small></div><div><b>${s.seed != null ? '#' + s.seed : '-'}</b><small>SEED</small></div></div>
          <div class="sum-line">
            <div><b data-count="${Math.round((l.ppg || 0) * 10)}" data-fmt="dec">${(+l.ppg || 0).toFixed(1)}</b><small>PPG</small></div>
            <div><b data-count="${Math.round((l.rpg || 0) * 10)}" data-fmt="dec">${(+l.rpg || 0).toFixed(1)}</b><small>RPG</small></div>
            <div><b data-count="${Math.round((l.apg || 0) * 10)}" data-fmt="dec">${(+l.apg || 0).toFixed(1)}</b><small>APG</small></div>
          </div>
        </div>
        ${bracketBtn()}
        ${paydayCard()}
        ${s.legend ? `<div class="card legend-won" style="--tc:${s.legend.team.primary}"><small>${glyph('crown', '#ffd23f')} FRANCHISE LEGEND</small><b>“${esc(s.legend.nick)}”</b><p>20 seasons with the ${esc(s.legend.team.name)}. Nobody else in team history can ever wear this name.</p></div>` : ''}
        <div class="sec">AWARDS</div>
        ${leagueDeskCard()}
        ${(s.awards || []).length ? `<div class="card awards">${s.awards.map(a => `<div class="aw">${ico('trophy')}<span>${esc(a)}</span></div>`).join('')}</div>` : '<div class="card dim center">No awards this season.</div>'}
        <button class="btn big gold" data-act="offers">${ico('contract')} ${FOc() ? 'FRONT OFFICE' : 'SEE OFFERS'}</button>
      </div>`, 'office');
    if (champs) setTimeout(() => { flash('#ffd23f'); Snd.play('cheer'); }, 300);
    if (s.legend) setTimeout(() => { bigText2('FRANCHISE LEGEND', '“' + s.legend.nick.toUpperCase() + '”', 'gold', 2600); flash('#ffd23f'); Snd.play('cheer'); }, champs ? 1400 : 400);
  }
  function renderOffers() {
    const offers = offCache.offers, cur = state.player.teamId;
    twSync();
    show(`${twBtn('float')}<div class="off-top"><span class="tag gold">FREE AGENCY</span><span class="tag">AGE ${state.player.age}</span></div>
      <div class="off-body">
        <div class="agent">${ico('contract', 'lg')}<p>"${offers.length} teams want you. Pick wisely, kid."</p></div>
        ${offers.map((o, i) => {
          const t = o.team || teamById(o.teamId) || {}, c = t.coach, top = rosterOf(t.id).filter(p => p && !p.isMe)[0];
          return `<div class="card offer ${o.teamId === cur ? 'cur' : ''}">
            <div class="of-top">${logo(t, 'lg')}<div class="of-name"><b>${esc(t.city || '')}</b><span>${esc(t.name || '')}</span></div>
              <div class="of-tags"><span class="tag role-${esc(String(o.role).toLowerCase())}">${esc(String(o.role || '').toUpperCase())}</span>${o.teamId === cur ? '<span class="tag">CURRENT</span>' : ''}</div></div>
            ${c || top ? `<div class="of-scout">${c ? `<span>${glyph('whistle', '#9d97c9')} ${esc(c.name)}${c.style ? ` · <em>${esc(c.style)}</em>` : ''}</span>` : ''}${top ? `<span>${top.superstar ? glyph('crown', '#ffd23f') : glyph('star', '#ffd23f')} ${esc(top.name)} · ${Math.round(top.ovr || 0)}</span>` : ''}</div>` : ''}
            <div class="of-deal"><div><b>${esc(kShort(kOffer({ tid: o.teamId, amt: o.salary, yrs: o.years })))}</b><small>PER SEASON</small></div><div><b>${o.years}</b><small>SEASON${o.years === 1 ? '' : 'S'}</small></div>
              <button class="btn sm scout" data-act="teamm" data-arg="${esc(t.id)}">TEAM</button>
              <button class="btn gold sign" data-act="sign" data-arg="${i}">SIGN</button></div></div>`;
        }).join('') || '<div class="card dim center">No offers right now.</div>'}
        <button class="btn wide" data-act="summary">BACK TO SUMMARY</button>
      </div>`, 'office');
  }
  function doSign(i) {
    const o = offCache.offers[+i]; if (!o) return;
    const t = o.team || teamById(o.teamId) || {};
    modal({ title: 'SIGN CONTRACT?', body: `${teamName(t)}: ${o.role}, ${kShort(kOffer({ tid: o.teamId, amt: o.salary, yrs: o.years }))} per season for ${o.years} season${o.years === 1 ? '' : 's'}.`,
      buttons: [{ label: 'NOT YET', value: false }, { label: 'SIGN IT', value: true, cls: 'gold' }] })
      .then(ok => {
        if (!ok) return;
        const a0 = archSnap(state.player);
        try { state = sim('signOffer', state, o) || state; state = sim('startNextSeason', state) || state; } catch (e) { console.error(e); toast('Could not sign', 'bad'); return; }
        save(); offCache = null; Snd.play('perfect'); flash('#ffd23f');
        goHub('today');
        setTimeout(() => toast(`Season ${state.season} begins with the ${teamName(myTeam())}!`, 'good'), 300);
        setTimeout(() => archCheck(a0), 2600);
      });
  }

  // v24: the front office. Your deal, free agency day by day, the draft, and every move around the league.
  function renderOffice() {
    let v = null;
    try { v = sim('foOpen', state); } catch (e) { console.error(e); }
    if (!v) { renderOffers(); return; }
    const lot = simQ('foLottery', state);
    if (lot && !lot.live && !lot.seen && !offCache.lot) { offCache.lot = 1; lotteryShow(false, 'TO THE FRONT OFFICE').then(renderOffice); return; }   // v102: the lottery first
    const notes = (sim('foNotices', state) || []);
    offCache.notes = (offCache.notes || []).concat(notes);
    const my = myTeam(), mine = v.mine, open = mine.fa && !mine.signed, last = v.stage === 'fa' && v.day >= v.days;
    const stage = open ? (v.stage === 'resign' ? 'RE-SIGN WINDOW' : `FREE AGENCY · DAY ${v.day} OF ${v.days}`) : v.stage === 'fa' ? `FREE AGENCY · DAY ${v.day} OF ${v.days}` : 'MOVES DONE';
    const note = n => {
      const t = teamById(n.to || n.tid), f = teamById(n.from);
      if (n.kind === 'traded') return `<div class="card fo-note hot" style="--tc:${t.primary}">${logo(t, 'lg')}<div><b>YOU'VE BEEN TRADED</b><p>The ${esc(f.name)} sent you to the ${esc(teamName(t))}${n.why === 'request' ? ', like you asked' : n.why === 'ego' ? '. The GM wanted you gone' : n.why === 'rebuild' ? '. They are starting over' : n.why === 'money' ? ' to cut salary' : ''}. Your contract comes with you.</p></div></div>`;
      if (n.kind === 'newgm') return `<div class="card fo-note"><b>NEW GM</b><p>The owner fired ${esc(n.old)}. ${esc(n.gm)} runs the front office now, and your relationship starts over.</p></div>`;
      if (n.kind === 'teamopt') return `<div class="card fo-note"><b>OPTION DECLINED</b><p>The ${esc(t.name)} declined their option on your final year. You are a free agent.</p></div>`;
      return '';
    };
    const offerCard = o => {
      const t = o.team, g = o.gm || {}, cur = o.tid === state.player.teamId, ko = kOffer(o), tk = kTake(o, v.marketValue);
      const champ = o.champ >= 0.02 ? `title odds ~${Math.round(o.champ * 100)}%` : o.strat === 'rebuild' ? 'rebuilding' : o.strat === 'contend' ? 'contending' : 'developing';
      return `<div class="card offer ${cur ? 'cur' : ''}">
        <div class="of-top">${logo(t, 'lg')}<div class="of-name"><b>${esc(t.city)}</b><span>${esc(t.name)}</span></div>
          <div class="of-tags"><span class="tag role-${esc(String(o.role).toLowerCase())}">${esc(String(o.role).toUpperCase())}</span>${cur ? '<span class="tag">CURRENT</span>' : ''}${o.raised ? '<span class="tag teal">RAISED</span>' : ''}</div></div>
        <div class="of-scout"><span>${ico('contract', 'sm')} GM ${esc(g.name || '')} · <em>${esc(g.type || '')}</em></span>
          <span class="of-gm">RISK <b>${g.risk}</b> · EGO <b>${g.ego}</b> · BUSINESS <b>${g.biz}</b></span>
          <span>${glyph('star', '#ffd23f')} #${o.rank} team · ${esc(champ)} · would be your ${o.slot === 1 ? 'best player' : o.slot <= 5 ? 'starter' : 'bench guy'}</span>
          ${o.why ? `<span class="of-why">${esc(o.why.charAt(0).toUpperCase() + o.why.slice(1))}</span>` : ''}
          ${o.line ? `<span class="fo-line">${esc(o.line)}</span>` : ''}
          ${tk ? `<span class="of-take t-${tk.k}"><b>${tk.label}</b> ${esc(tk.line)}</span>` : ''}</div>
        <div class="of-deal"><div><b>${kBig(ko)}</b><small>PER SEASON</small></div><div><b>${o.yrs}${o.opt ? `<i class="opt">${o.opt === 'P' ? '+PO' : '+TO'}</i>` : ''}</b><small>SEASON${o.yrs === 1 ? '' : 'S'}</small></div>
          <button class="btn sm scout" data-act="teamm" data-arg="${esc(t.id)}">TEAM</button>
          <button class="btn sm teal ${o.canCounter ? '' : 'off'}" data-act="foCtr" data-arg="${esc(o.tid)}">${agentNow() ? 'AGENT' : 'COUNTER'}</button>
          <button class="btn gold sign" data-act="foSign" data-arg="${esc(o.tid)}">SIGN</button></div>
        <p class="of-total">${esc(kTot(ko, o.yrs))} total${o.opt === 'P' ? ' · you can opt out before the last season' : o.opt === 'T' ? ' · they can decline the last season' : ''} · team would be ${esc(o.tier.toLowerCase())}</p></div>`;
    };
    let body = '';
    if (open) {
      const n = v.offers.length;
      const line = v.stage === 'resign' ? `${esc(v.gm ? v.gm.name : 'The GM')} wants to keep you. Nobody else can talk to you until you sign or test the market.`
        : mine.cut === 'rel' ? `The ${esc(my.name)} aren't bringing you back. The GM made that clear.` : mine.cut === 'value' && v.day <= 1 ? `The ${esc(my.name)} didn't make an offer. Time to find a new home.`
        : n ? `${n} team${n === 1 ? ' has an offer' : 's have offers'} out. Every GM can see the others' numbers.` : 'No offers yet. Wait a day: GMs are still doing their math.';
      const ag = agentNow();
      body += `<div class="agent">${ico('contract', 'lg')}<p>"${line}"</p></div>
        <button class="card fo-agency ${ag ? 'has' : ''}" data-act="cityGo" data-arg="agency"><small>${ag ? 'YOUR AGENT' : 'NO AGENT'}</small><b>${ag ? esc(ag.name) : 'You\'re reading these offers on your own'}</b><span>${ag ? `CONTRACTS ${ag.c}/10 · NEGOTIATION ${ag.n}/10` : 'Without an agent you only get a rough idea of each number. Tap to visit The Agency.'}</span><i>›</i></button>
        <div class="card fo-mkt"><div><b>${$M(v.marketValue)}</b><small>MARKET VALUE</small></div><div><b>${$M(v.max)}</b><small>YOUR MAX</small></div><div><b>${v.exp}</b><small>SEASONS IN</small></div></div>
        ${v.offers.map(offerCard).join('') || '<div class="card dim center">No offers on the table right now.</div>'}
        ${(v.gone || []).length ? `<div class="card fo-gone">${v.gone.map(g => `<p>${logo(g.team, 'xs')} The ${esc(g.team.name)} ${esc(g.why)}.</p>`).join('')}</div>` : ''}
        ${v.stage === 'resign' ? `<button class="btn big" data-act="foTest">TEST FREE AGENCY<small>THE GM MAY NOT LOVE IT</small></button>`
          : `<button class="btn big ${last ? 'coral' : ''}" data-act="foWait">${last ? 'LAST DAY: TAKE THE BEST DEAL LEFT' : 'WAIT A DAY'}<small>${last ? '' : 'OFFERS CAN RISE, OR GO AWAY'}</small></button>`}`;
    } else {
      body += contractCard() + `<button class="btn big gold" data-act="foStart">${ico('play')} START SEASON ${state.season + 1}</button>`;
    }
    const mkt = v.market.length ? `<div class="sec">TOP FREE AGENTS</div><div class="card fo-fa">${v.market.map(p => `<div class="fa-row"><b>${esc(p.name)}</b><small>${esc(p.pos)} · ${p.ovr} OVR · ${p.age}${p.loy ? ` · ${esc(p.loy)}` : ''}</small><span>${p.top ? `${p.offers} offer${p.offers === 1 ? '' : 's'} · best ${esc((teamById(p.top.tid) || {}).abbr || '')} ${$M(p.top.amt)}×${p.top.yrs}` : 'no offers'}</span></div>`).join('')}</div>` : '';
    // v63: two rounds, 60 picks, with each prospect's potential (POT) and why his team took him
    const drRow = d => `<div class="fa-row ${d.tid === state.player.teamId ? 'me' : ''}"><b>#${d.pick}${d.round === 2 ? ' R2' : ''} ${esc((teamById(d.tid) || {}).abbr || '')}</b><small>${d.u != null && Cg() ? Cg().logo(d.u, 'xs') + ' ' : ''}${esc(d.name)} · ${esc(d.pos)}${d.from ? ` · ${esc(d.from)}` : ''}<em>${d.ovr} OVR${d.pot ? ` · POT ${d.pot}` : ''} · AGE ${d.age}</em></small><span>${[d.pot >= 90 ? 'franchise talent' : '', d.why === 'need' ? 'filled a need' : d.why === 'steal' ? `a steal (#${d.board} on the board)` : d.why === 'reach' ? `a reach (#${d.board} on the board)` : '', d.flag === 'question' ? 'controversial pick' : d.flag === 'raw' ? 'raw teenager' : d.flag === 'polished' ? 'ready now' : '', d.moved ? 'moved back by the apron' : ''].filter(Boolean).join(' · ')}</span></div>`;
    const drTop = v.draft.filter(d => d.pick <= 5 || d.pot >= 90 || d.tid === state.player.teamId);
    const dr = v.draft.length ? `<div class="sec">THE DRAFT${v.draft.length > 30 ? ' · 2 ROUNDS' : ''}</div><div class="card fo-fa">${drTop.map(drRow).join('')}${v.draft.length > drTop.length ? `<details class="dr-all"><summary>ALL ${v.draft.length} PICKS</summary>${v.draft.map(drRow).join('')}</details>` : ''}</div>` : '';
    const mineMv = v.moves.filter(e => (e.t || []).indexOf(state.player.teamId) >= 0);
    twSync();
    show(`${twBtn('float')}<div class="off-top"><span class="tag gold">OFFSEASON</span><span class="tag">${stage}</span></div>
      <div class="off-body">
        ${offCache.notes.map(note).join('')}
        ${body}
        ${open ? '' : `${relCard()}${financeCard(my, false)}`}
        ${mineMv.length ? `<div class="sec">${esc(my.name.toUpperCase())} MOVES</div><div class="card mv-list">${movesList(mineMv, 12)}</div>` : ''}
        ${mkt}${lotteryHTML()}${dr}
        <div class="sec">AROUND THE LEAGUE</div><div class="card mv-list">${movesList(v.moves, 30) || '<p class="dim center">Quiet so far.</p>'}</div>
        <button class="btn wide" data-act="summary">BACK TO SUMMARY</button>
      </div>`, 'office');
    if (offCache.notes.some(n => n.kind === 'traded') && !offCache.flashed) { offCache.flashed = 1; setTimeout(() => { flash('#ff5a4e'); Snd.play('alert'); }, 200); }
    setTimeout(arrivalCheck, 700);   // v33: traded, or signed somewhere new: welcome to the new team
  }
  function foOffer(tid) { const v = simQ('foView', state); return v && (v.offers || []).find(o => o.tid === tid); }
  function foSign(tid) {
    const o = foOffer(tid); if (!o) return;
    const ko = kOffer(o), v0 = simQ('foView', state) || {}, tk = kTake(o, v0.marketValue);
    modal({ title: 'SIGN CONTRACT?', body: `${teamName(o.team)}: ${kShort(ko)} a season for ${o.yrs} season${o.yrs === 1 ? '' : 's'}${o.opt === 'P' ? ', with a player option on the last year' : ''}. Expected role: ${o.role}.${ko.exact ? '' : ko.lo != null ? ' You\'re not sure of the exact number.' : ' That is your agent\'s read.'}${tk && tk.k === 'low' ? ' ' + tk.line : ''} Paid at the end of each season.`,
      buttons: [{ label: 'NOT YET', value: false }, { label: 'SIGN IT', value: true, cls: 'gold' }] })
      .then(ok => {
        if (!ok) return;
        const r = sim('foAct', state, 'sign', tid) || {};
        if (!r.ok) { toast(r.why || 'Could not sign', 'bad'); renderOffice(); return; }
        Snd.play('perfect'); flash('#ffd23f');
        toast(r.moved ? `You signed with the ${r.team.name}!` : `You re-signed with the ${r.team.name}!`, 'good');
        renderOffice();
      });
  }
  // counter: the GM's ego decides how he takes it. v35: you no longer type a number. With an agent, the agent reads how far
  // the GM will go and asks for it (their Negotiation decides how well); without one you ask for "a little" or "a lot" more.
  function foCounter(tid, ext) {
    const o = ext ? simQ('extView', state) : foOffer(tid); if (!o) return;
    const g = o.gm || {}, A = agentNow(), team = o.team;
    const warn = g.ego >= 67 ? 'Proud GM: push too hard, too often, and he may pull the offer.' : g.ego <= 33 ? 'Patient GM: he will hear you out.' : 'He will listen, within reason.';
    const yrsSel = `<div class="ctr-row"><small>SEASONS</small><select id="ctr-yrs">${[1, 2, 3, 4, 5].map(y => `<option value="${y}" ${y === o.yrs ? 'selected' : ''}>${y}</option>`).join('')}</select></div>`;
    const ko = ext ? kExt(o) : kOffer(o);
    const buttons = A ? [{ label: 'CANCEL', value: false }, { label: 'NEGOTIATE', value: 'agent', cls: 'gold' }]
      : [{ label: 'CANCEL', value: false }, { label: 'A LITTLE MORE', value: 'p10', cls: 'teal' }, { label: 'A LOT MORE', value: 'p25', cls: 'gold' }];
    modal({ title: A ? 'LET YOUR AGENT NEGOTIATE' : 'COUNTER', cls: 'fo-ctr', buttons,
      html: `<div class="m-body">${esc(teamName(team))} offer ${esc(kShort(ko))} for ${o.yrs} season${o.yrs === 1 ? '' : 's'}. ${esc(warn)}</div>
        ${A ? `<div class="ctr-agent">${agentFace(A)}<div><b>${esc(A.name)}</b><small>NEGOTIATION ${A.n}/10</small><p>"Leave the number to me. I'll find out how far ${esc(g.name ? g.name.split(' ').pop() : 'he')} will go."</p></div></div>`
          : `<p class="dim sm">You don't know the exact number on the table, so you can only ask for more. An agent would know what to ask for.</p>`}
        ${yrsSel}` })
      .then(ask => {
        const yrs = +(($('#ctr-yrs', app) || {}).value || o.yrs);
        if (!ask) return;
        const r = ext ? sim('extAct', state, 'counter', ask, yrs) : sim('foAct', state, 'counter', tid, ask, yrs);
        if (!r || !r.ok) { toast((r && r.why) || 'Could not send that', 'bad'); return; }
        save();
        if (r.signed) { Snd.play('perfect'); flash('#ffd23f'); toast('Deal! Extension signed.', 'good'); refreshHub(); return; }
        if (r.noAsk) { Snd.play('tap'); modal({ title: 'YOUR AGENT', body: `${A ? A.name.split(' ')[0] : 'Your agent'}: "That's already about as high as they'll go. I wouldn't push it. Sign it, or wait and see who else calls."`, buttons: [{ label: 'OK', value: true, cls: 'gold' }] }); return; }
        const res = r.res || {}, K = { agree: 'DEAL', meet: 'THEY MOVED', firm: 'THEY HELD FIRM', pull: 'OFFER PULLED' };
        const now = r.offer ? kOffer(r.offer) : ext ? kExt(simQ('extView', state) || o) : null;
        Snd.play(res.kind === 'pull' ? 'bad' : res.kind === 'firm' ? 'tap' : 'coin');
        modal({ title: K[res.kind] || 'RESPONSE', body: `${g.name || 'The GM'}: ${res.line || ''}${now && res.kind !== 'pull' && res.kind !== 'firm' ? ` Now ${kShort(now)} for ${(r.offer || {}).yrs || yrs}.` : ''}`, buttons: [{ label: 'OK', value: true, cls: 'gold' }] })
          .then(() => { if (ext) refreshHub(); else renderOffice(); });
      });
  }
  // a small portrait of an agent (the city's agency draws the same faces)
  function agentFace(A) {
    const S = window.HR && window.HR.Sprites; let src = '';
    try { if (S && S.bust) src = S.bust(A.look, { primary: A.suit, secondary: '#f4f1ff' }, A.face || 'smile').toDataURL(); } catch (e) { src = ''; }
    return src ? `<img class="ag-face" src="${src}" alt="">` : '';
  }
  function foWait() {
    const v = simQ('foView', state) || {};
    const go = () => { sim('foAct', state, 'wait'); Snd.play('tick'); renderOffice(); };
    if (v.stage === 'fa' && v.day >= v.days && v.mine && v.mine.fa && !v.mine.signed) {
      modal({ title: 'LAST DAY', body: 'Free agency closes today. If you don\'t pick, you take the best deal still on the table (or a minimum deal somewhere).', buttons: [{ label: 'BACK', value: false }, { label: 'CLOSE IT OUT', value: true, cls: 'coral' }] })
        .then(ok => { if (ok) go(); });
    } else go();
  }
  function foTest() {
    modal({ title: 'TEST FREE AGENCY?', body: 'Every team can bid on you. Your team\'s offer stays on the table, but the GM may take it personally.', buttons: [{ label: 'STAY IN TALKS', value: false }, { label: 'TEST IT', value: true, cls: 'gold' }] })
      .then(ok => { if (!ok) return; sim('foAct', state, 'testfa'); Snd.play('whoosh'); renderOffice(); });
  }
  function foStart() {
    const a0 = archSnap(state.player);
    try { state = sim('startNextSeason', state) || state; } catch (e) { console.error(e); toast('Could not start the season', 'bad'); return; }
    save(); offCache = null; Snd.play('perfect'); flash('#ffd23f');
    goHub('today');
    setTimeout(() => toast(`Season ${state.season} begins with the ${teamName(myTeam())}!`, 'good'), 300);
    setTimeout(() => archCheck(a0), 2600);
  }
  function extAct(kind) {
    if (kind === 'counter') { foCounter(null, true); return; }
    const e = simQ('extView', state); if (!e) return;
    const ok = kind === 'accept';
    modal({ title: ok ? 'SIGN THE EXTENSION?' : 'DECLINE?', body: ok ? `${kShort(kExt(e))} a season for ${e.yrs} more season${e.yrs === 1 ? '' : 's'}, starting next year. Paid at the end of each season.` : 'You will hit free agency this summer. The GM will remember.',
      buttons: [{ label: 'BACK', value: false }, { label: ok ? 'SIGN IT' : 'DECLINE', value: true, cls: ok ? 'gold' : 'danger' }] })
      .then(go => {
        if (!go) return;
        sim('extAct', state, ok ? 'accept' : 'decline');
        if (ok) { Snd.play('perfect'); flash('#ffd23f'); toast('Extension signed!', 'good'); } else Snd.play('tap');
        refreshHub();
      });
  }
  function tradeReq() {
    if (state.player.tradeReq && state.player.tradeReq.s === state.season) return;
    const FOm = window.HR && window.HR.FO;
    if (FOm && state.fo && FOm.tradeLocked(state)) { toast(`Play a full season with the ${myTeam().name} before you ask for a trade.`, 'bad'); return; }
    const g = simQ('gmView', state, state.player.teamId) || {};
    modal({ title: 'REQUEST A TRADE?', body: `This goes to ${g.name || 'the GM'} (${g.type || ''}). It will hurt your relationship. Trades happen in the offseason; the GM decides whether to honour it.`,
      buttons: [{ label: 'NEVER MIND', value: false }, { label: 'ASK FOR IT', value: true, cls: 'danger' }] })
      .then(ok => {
        if (!ok) return;
        const r = sim('requestTrade', state) || {};
        if (!r.ok) { toast(r.why || 'Not now', 'bad'); return; }
        Snd.play('alert');
        modal({ title: r.honor ? 'HE\'LL SHOP YOU' : 'HE SAID NO', body: `${g.name || 'The GM'}: ${r.line} ${r.honor ? 'Expect calls ' + r.when + '.' : 'He is not looking to move you.'}`, buttons: [{ label: 'OK', value: true, cls: 'gold' }] }).then(() => refreshHub());
      });
  }

  // ------------------------------------------------------------------ actions (event delegation)
  const ACT = {
    tw: () => openTweeter(),
    phone: () => { if (Ph()) Ph().open(); else openTweeter(); },
    hofTw: a => openTweeter(a),   // v37: a Hall of Famer's (still live) Tweeter account
    biz: () => openBiz(), enDoor: () => { Snd.play('tap'); enPlay(); },
    openCreate, startCareer, openDraft: () => openDraft(), dnInfo: () => dnInfo(), dnOrigin: a => dnAct('origin', a), dnGo: () => dnAct('go'), dnSkip: () => { DN.skip = !DN.skip; const b = $('.dn-skip', ui); if (b) b.classList.toggle('on', DN.skip); if (DN.skip && window.HR && window.HR.Voice) window.HR.Voice.stop(0); if (DN.typing) DN.typing(); },
    crStep: a => setStep(a), bdAuto: () => buildAct('fill'), bdFill: () => buildAct('fill'), bdReset: () => buildAct('reset'),
    crSpend: () => { draft.warn = null; renderGo(); const c = $('#create', ui), r = $('.bd-row .pl:not(.off)', ui); if (c && r) r.closest('.bd-row').scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }); retrigger($('#bd-head', ui), 'bump'); },
    lk: a => lookAct(a), bb: a => barbSwatch(a), barber: () => openBarber(),
    dice: () => createAct('dice'), num: a => createAct('num', a), hair: a => createAct('hair', a), pos: a => createAct('pos', a),
    skin: a => createAct('skin', a), hc: a => createAct('hc', a), hb: a => createAct('hb', a), shoe: a => createAct('shoe', a),
    ht: a => createAct('ht', a), wt: a => createAct('wt', a), ws: a => createAct('ws', a), btype: a => createAct('btype', a),
    place: a => { const L = LANES()[a]; if ((L ? L[0] : a) !== hubAt()) openSub(a); else { laneClose(); const B = $('#hub-body', ui); if (B) B.scrollTop = 0; } }, pg: a => openSub(a), back: () => hubBack(), step: a => hubStep(+a), laneList: () => laneList(), psub: a => pickSub(a), totInfo: () => totInfo(), mvMore: () => { mvN += 24; renderTab(true); },
    tvOff: a => toast(a === 'pre' ? 'Tip-off is on before your next game' : 'The Fallout is on after your next game'),
    pcard: a => openPlayerCard(REG.get(a)),
    pcid: a => openCardById(a), hsea: a => openSeason(a), hros: a => openPastTeam(a), bracket: () => openBracket(), bkser: a => openSeries(a), htab: (a, b) => seasonTab(a, b), college: a => openCollege(a || 'home'), collegeOf: a => openCollege('person', a), box: a => openBox(a), stv: (a, b) => stView(a, b), tndEdit: () => tendEdit(),
    origin: a => openOrigin(a), oPicker: a => openOriginPicker(a), oPick: a => originPick(a), oRoll: () => originRoll(), trInfo: () => openTraitInfo(), tlInfo: () => openToolsInfo(), itgInfo: () => openIntInfo(), bdInfo: a => openBadges(a),
    guide: () => openGuide(),
    teamm: a => openTeam(a),
    play: playGate, dynWatch: a => dynWatch(a), dynTog: dynToggle, train: doTrain, rest: doRest, up: doUpgrade, buy: doBuy, reset: doReset, moveOut: moveOut, moveIn: moveIn,
    offseason: () => goOffseason(), offers: () => goOffseason('offers'), summary: () => goOffseason('summary'), sign: doSign,
    cityGo: a => cityGo(a),
    foSign: a => foSign(a), foCtr: a => foCounter(a), foWait: () => foWait(), foTest: () => foTest(), foStart: () => foStart(),
    extOk: () => extAct('accept'), extNo: () => extAct('decline'), extCtr: () => extAct('counter'), tradeReq: () => tradeReq(),
    mute: (a, b) => {
      Snd.muted = !Snd.muted; store.set('hr_mute', Snd.muted ? '1' : '0');
      { const M = Mus(); if (M) M.mute(Snd.muted); }
      $$('[data-act="mute"]', ui).forEach(x => { x.innerHTML = glyph(Snd.muted ? 'mute' : 'sound'); });
      if (!Snd.muted) Snd.play('coin');
    },
    cam: () => {
      const m = camMode() === 'behind' ? 'side' : 'behind'; store.set('hr_cam', m); scene('setCamMode', m);
      const b = $('#b-cam', ui); if (b) b.classList.toggle('teal', m === 'behind');
      toast(m === 'behind' ? 'Camera: behind the ball' : 'Camera: sideline', 'good'); Snd.play('tap');
    },
    speed: () => {
      if (!G) return;
      if (G.live && !G.exh) {   // v13: in your career games this is how fast the game plays itself while it doesn't need you
        const v = SIMXS[(SIMXS.indexOf(simX()) + 1) % SIMXS.length]; store.set('hr_simx', String(v));
        const sb = $('#b-speed', ui); if (sb) sb.textContent = 'SIM ' + v + 'X';
        toast(`Simulated stretches play at ${v}x`, 'good'); return;
      }
      G.speed = G.speed === 2 ? 1 : 2; store.set('hr_speed', String(G.speed)); if (G.live) scene('setMatchSpeed', G.speed); const b = $('#b-speed', ui); if (b) { b.textContent = G.speed + 'X'; b.classList.toggle('gold', G.speed === 2); }
    },
    lv: (a, b, e) => { if (a === 'shoot' && e && e.detail !== 0) return; liveCmd(String(a || '')); },
    exh: () => goExh(),
    lab: () => labPick(),
    // v66 commissioner mode
    cmDraft: () => cmDraft(), lotShow: a => lotteryShow(!!a), cmPick: (a, b) => cmPick(b.closest('.cm-draft'), a),
    cmGo: () => goCommish(), cmExit: () => exitCm(), cmSim: a => cmSim(a), cmStop: () => { if (cmRun) cmRun.stop = true; },
    cmSub: a => { cmSub = a; cmN = 40; cmQ = ''; cmBody(); }, cmPos: a => { cmPos = a; cmN = 40; cmBody(true); }, cmMore: () => { cmN += 60; cmBody(true); }, cmFilAdd: a => cmFilAdd(a), cfStep: a => { const [id, d] = a.split(':'); if (cfNew) cfSet(id, cfNew[id] + +d); }, cmFilDel: a => { cmFil.splice(+a, 1); cmN = 40; Snd.play('tick'); cmBody(true); }, cmFilClr: () => { cmFil = []; cmN = 40; cmBody(true); },
    mvpInfo: () => openMvpInfo(), cmQClr: () => { cmQ = ''; cmN = 40; cmBody(true); const i = $('#cm-q', ui); if (i) i.focus(); },
    cmSched: () => cmSchedule(), cmMeet: () => cmMatchups(), cmMfSlot: a => { cmMf.slot = +a ? 1 : 0; cmMfDraw(); }, cmMfPick: a => cmMfPick(a), cmCreate: () => cmCreateAct(), cmSkills: (a, b) => cmSkills(a, b), cmNew: () => cmNewAsk(), cmEdit: a => cmEditor(a),
    exhSlot: a => { if (!exhPick) return; exhPick.slot = a === 'b' ? 'b' : 'a'; renderExh(); },
    exhTeam: a => {
      if (!exhPick) return; const k = exhPick.slot, o = k === 'a' ? 'b' : 'a';
      if (exhPick[o] === a) exhPick[o] = exhPick[k];       // picked the other side's team: swap them
      exhPick[k] = a; exhPick.slot = o; renderExh();
    },
    exhGo: () => startExh(),
    exhBack: () => { if (state && state.player) goHub('today'); else goTitle(); },
    exhAgain: () => { if (G && G.live) { cancelAnimationFrame(G.raf); scene('stopMatch'); } G = null; goExh(); },
    rules: () => rulesModal(false),
    momBack: () => { const g = G; if (g && g.mom && g.momLive && !g.paused) momOut(g, true); },
    exhDone: () => leaveExh(),
    warmOut: a => { if (G && G.warm) { Snd.play('tap'); warmDone(G, a === 'tip' ? 'tip' : 'next'); } },
    // v65 All-Star weekend
    asC: () => { if (asDue()) startContest(); }, asG: () => { const V = asView(); if (V && V.contest && !V.game) startASGame(); },
    asCSim: () => { simQ('allStarContestSim', state); save(); Snd.play('coin'); isCm() ? cmRefresh() : refreshHub(); },
    asGSim: () => { const V = asView(); if (!V || !V.contest || V.game) return; simQ('allStarGameSim', state); save(); Snd.play('coin'); isCm() ? cmRefresh() : refreshHub(); },
    asRos: () => asRosters(), asField: () => asFieldList(), asBack: () => asBack(),
    csTo: a => csSkip(a), csNext: () => { if (CT) { CT.C.next(); CT.key = null; } }, csSkip: () => csSkip('next'), csEnd: () => csEndAsk(),
    csFast: () => { if (!CT) return; CT.fast = !CT.fast; scene('setMatchSpeed', CT.fast ? 2 : 1); CT.key = null; csPanel(); },
    od: (a, el) => { const O = ODm(); if (O) O.act(String(a || ''), el); },
    qlen: () => {
      const R = careerG(G) && rulesOf();
      if (R) { const q = R.qlen === 6 ? 12 : 6; simQ('setRules', state, { qlen: q }); save(); const e = $('#b-qlen', ui); if (e) e.textContent = q + 'M Q'; toast(`${q}-minute quarters from your next game`, 'good'); return; }
      const i = QLENS.indexOf(qlenMin()), v = QLENS[(i + 1) % QLENS.length]; store.set('hr_qlen', String(v));
      const b = $('#b-qlen', ui); if (b) b.textContent = v + 'M Q';
      toast(`${v}-minute quarters from your next game`, 'good');
    },
    pause: () => {
      const g = G; if (!g || !g.live || g.ended) return;
      if (g.exh && !g.mc) {
        g.paused = !g.paused; scene('pauseMatch', g.paused);
        const b = $('#b-pause', ui); if (b) { b.textContent = g.paused ? 'RESUME' : 'PAUSE'; b.classList.toggle('gold', g.paused); }
        return;
      }
      if (g.prac) { pracPause(g); return; }
      if (g.warm) { warmPause(g); return; }
      if (g.street) {   // v48 the 1v1: walking off is a forfeit
        if (g.paused) return;
        g.paused = true; scene('pauseMatch', true); shUp(null); closeLiveMeter(g);
        modal({ title: 'PAUSED', body: g.street.only != null ? 'Leave the lab? Nothing here counts.' : 'Walk off and it counts as a loss. ' + esc(g.street.first) + ' will be telling everybody.', cancel: false,
          buttons: [{ label: 'RESUME', value: false, cls: 'teal' }, { label: 'WALK OFF', value: true, cls: 'coral' }] })
          .then(quit => { if (G !== g || g.ended) return; if (!quit) { g.paused = false; g.lastT = performance.now(); scene('pauseMatch', false); return; } finishStreet(g, true); });
        return;
      }
      if (g.mc) { mcPause(g); return; }
      // v14.1 (Shine: "im in a game and i dont want to anymore"): PAUSE opens a menu with a way out. Quitting throws the
      // game away: nothing is written to the save, the game stays on the schedule.
      if (g.paused) return;
      g.paused = true; scene('pauseMatch', true); shUp(null); closeLiveMeter(g);
      modal({ title: 'PAUSED', body: 'Quit leaves this game without saving it. It stays on your schedule and you can play it again.', cancel: false,
        buttons: [{ label: 'RESUME', value: false, cls: 'teal' }, { label: 'QUIT GAME', value: true, cls: 'coral' }] })
        .then(quit => {
          if (G !== g || g.ended) return;
          if (!quit) { g.paused = false; g.lastT = performance.now(); scene('pauseMatch', false); return; }
          g.ended = true; cancelAnimationFrame(g.raf); scene('stopMatch'); G = null;
          $$('.catch, .qbanner, .bigtxt', app).forEach(e => e.remove());
          goHub('today');
        });
    },
    skip: () => {
      const g = G; if (!g || g.ended || g.simEnd || g.tut) return;
      if (g.live) {   // v22: a live game can be simulated to the final buzzer too
        if (g.paused && !g.exh) return;
        const was = !!g.paused;
        g.paused = true; scene('pauseMatch', true); try { shUp(null); } catch (e) { /* no thumb down */ } closeLiveMeter(g);
        modal({ title: 'SIM TO END?', cancel: false, body: g.exh ? 'The rest of this game is simulated in a moment.' : 'The rest of this game is simulated, with your player on autopilot. What you have done so far counts, and you still get your stats and rewards.',
          buttons: [{ label: g.exh ? 'KEEP WATCHING' : 'KEEP PLAYING', value: false, cls: 'teal' }, { label: 'SIM IT', value: true, cls: 'coral' }] })
          .then(ok => {
            if (G !== g || g.ended) return;
            if (!ok) { g.paused = was; g.lastT = performance.now(); scene('pauseMatch', was); return; }
            const b = $('#b-pause', ui); if (b) { b.textContent = 'PAUSE'; b.classList.remove('gold'); }
            simLiveEnd(g);
          });
        return;
      }
      g.paused = true;
      modal({ title: 'SIM TO END?', body: 'The rest of this game is simulated. You still get your stats and rewards.',
        buttons: [{ label: 'KEEP PLAYING', value: false, cls: 'teal' }, { label: 'SIM IT', value: true, cls: 'coral' }] })
        .then(ok => { g.paused = false; if (ok && !g.ended) { g.skip = true; g.skipR(); } });
    },
    opt: a => { if (G && G.pick) G.pick(+a); },
    endSeason, watchFinish: () => {
      if (pendingShow() && awDone(state.broadcast) && Sim().releasePlayoffs(state)) { save(); goOffseason(); }
    },
    continue: leaveGate,
  };
  function onClick(e) {
    const h = e.target.closest && e.target.closest('[data-hold]');
    if (h) { if (e.detail === 0 && app.contains(h)) buildStep(h.dataset.k, +h.dataset.hold, true); return; }
    const b = e.target.closest('[data-act]');
    if (!b || !app.contains(b)) return;
    const fn = ACT[b.dataset.act]; if (!fn) return;
    if (b.dataset.act !== 'mute' && !(b.dataset.arg === 'shoot' && e.detail !== 0)) Snd.play('tap');
    try { fn(b.dataset.arg, b, e); } catch (err) { console.error(err); toast('Oops: ' + err.message, 'bad'); }
  }

  // ------------------------------------------------------------------ boot
  async function boot() {
    app = $('#app'); ui = $('#ui');
    if (!app || !ui) return;
    swInit();
    window.addEventListener('resize', () => { if ($('#hub-body', ui)) hubFit(); });   // v147 the tiles take the room there is
    if (Cg()) Cg().bind({ state: () => state, app, esc, ht, logo, pfImg, kitOf, glyphURL: bmp, teamById, find: id => { const f = simQ('cmFind', state, id); return f && f.p; }, openCard: id => openCardById(id), tap: () => Snd.play('tap'), sleep: on => { if (state && state.phase !== 'offseason' && !G) scene('sleep', !!on); },
      pickOrder: () => { const v = simQ('foLottery', state); return v && v.rows ? v.rows.slice().sort((a, b) => (v.live ? a.seed - b.seed : a.pick - b.pick)).map(r => teamById(r.own)) : null; } });
    if (ODm()) {   // v46 the off-day screens borrow the hub's helpers
      try {
        ODm().init({ st: () => state, save, refreshHub: () => { if ($('#hub-body', ui)) refreshHub(); }, renderTop: () => renderTop(), toast, modal, Snd, logo, teamById, myTeam, sim: (f, ...a) => simQ(f, ...a), records,
          agentFace, portraitURL, myKitN: n => kitOf(myTeam(), n), kitFor: (t, n) => kitOf(t, n), train: after => doTrain(after), trainRun, groups: () => AGROUPS(), goTab: t => { openSub(t); }, attend: (i, h) => startAttend(i, h), street: o => startStreet(o), practice: o => startPractice(o), tweeter: (p, f) => openTweeter(p, f), phoneBadge: () => twBadges(), app: () => app, flash, goHub, twSync, music, glow: () => glowNow() });
      } catch (e) { console.warn('offday init', e); }
    }
    if (Tr()) {   // v78 the new player's tutorial (tour.js) watches the screens and needs the save, the stage and the live game
      try {
        Tr().init({ st: () => state, save, app: () => app, Snd, game: () => G,
          pause: on => { if (!G || G.ended) return; G.paused = !!on; if (!on) G.lastT = performance.now(); scene('pauseMatch', !!on); if (on) { try { shUp(null); } catch (e) { /* no thumb down */ } } },
          locker: () => { setMode('hub'); scene('sleep', false); scene('setScene', 'locker', lockerOpts()); scene('setPose', 'idle'); show('', 'hub'); music('menu'); } });
      } catch (e) { console.warn('tour init', e); }
    }
    document.addEventListener('click', onClick);
    document.addEventListener('pointerdown', holdStart);
    // v16 the builder's bars are sliders
    document.addEventListener('pointerdown', bdDown);
    window.addEventListener('pointermove', bdMove, { passive: true });
    ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, bdUp));
    // v13 the dribble circle: the finger is followed wherever it goes once it has gone down inside the circle
    document.addEventListener('pointerdown', dzDown, { passive: false });
    window.addEventListener('pointermove', dzMove, { passive: true });
    ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, dzUp));
    document.addEventListener('pointerdown', shDown, { passive: false });
    document.addEventListener('pointerdown', mcDown, { passive: false });   // v50 the MyCareer buttons and pass bubbles
    ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, shUp));
    document.addEventListener('pointerdown', e => csHold(e, true), { passive: false });   // v65 the contest's SHOOT button
    ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, e => csHold(e, false)));
    window.addEventListener('blur', () => shUp(null));
    ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, holdEnd));
    window.addEventListener('blur', holdStop);
    document.addEventListener('visibilitychange', holdStop);
    document.addEventListener('pointerout', e => { if (hold.b && e.pointerType === 'mouse' && e.target === hold.b && !hold.b.contains(e.relatedTarget)) holdStop(); });
    document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('[data-hold]')) e.preventDefault(); });
    document.addEventListener('pointerdown', () => Snd.init(), { passive: true });
    document.addEventListener('touchstart', () => {}, { passive: true }); // enables :active on iOS
    document.addEventListener('gesturestart', e => e.preventDefault());
    document.addEventListener('dblclick', e => e.preventDefault());
    try { const c = $('#scene'); if (window.HR.Scene && HR.Scene.init) HR.Scene.init(c); } catch (e) { console.error('Scene.init failed', e); }
    if (!Sim()) { ui.innerHTML = '<div class="boot">HARDWOOD RIVALS<br><small>Game data failed to load.</small></div>'; return; }
    const indicator = document.createElement('button');
    indicator.id = 'save-ind';   // v112: a quiet note in the corner while it saves; the big button only when a save failed
    indicator.hidden = true;
    document.body.appendChild(indicator);
    indicator.onclick = () => HR.Saves.retry();
    const status = () => {
      const slot = HR.Saves.status();
      indicator.style.display = slot ? 'block' : 'none';
      indicator.hidden = !slot;
      if (!slot) return;
      indicator.disabled = !!slot.pending;
      if (slot.pending !== (indicator.className === "saving")) indicator.className = slot.pending ? 'saving' : 'btn sm coral';
      indicator.textContent = slot.pending ? 'SAVING…' : 'UNSAVED · ' + slot.error + ' TAP TO RETRY';
      if (slot.error && cmRun) cmRun.stop = true;
    };
    try {
      await HR.Saves.init([Sim().SAVE_KEY, Sim().CM_KEY], status);
    } catch (err) {
      console.error('Opening saves', err);
      ui.innerHTML = '<div class="boot">SAVES UNAVAILABLE<br><small>Check device storage and close other game windows.</small><br><button class="btn sm">RETRY</button></div>';
      ui.querySelector('button').onclick = () => location.reload();
      return;
    }
    try { state = Sim().load(); } catch (e) { state = null; }
    if (state && state.player && sim20Due()) { runSim20(); return; }
    if (state && state.player && (state.player.attrs || state.player.stats)) goHub('today');
    else if (quickLink()) quickStart();
    else { state = null; goTitle(); }
  }

  // ------------------------------------------------------------------ v25.2 one-time 20-season sim
  // Shine (Dec 2026): "Simulate 20 seasons and give it back to me ... it should simulate the character too". Once per
  // browser, the career already in this browser is played forward 20 seasons: every game simmed, skill points spent
  // on the ratings furthest from their ceiling, and each summer you re-sign or take the best offer. The career as it was
  // before is kept under SAVE_KEY + '-backup-pre20' (when there is room), and a recap is shown at the end.
  const SIM20 = 'hr_sim20_v1';
  // v39 (Shine: "Everytime i open your links it makes me simulate 20 years"): it was meant to run once, but a browser
  // that doesn't keep the game's storage ran it on every open. It no longer runs on its own.
  function sim20Due() { return false; }
  // v39 (Shine: "give me a link that skips the draft and puts me in the menu"): the game's link ending in #quick (or
  // #menu) opens straight on the career menu with a ready-made rookie when there is no career in this browser yet.
  function quickLink() { try { return /^#(quick|quick-start|menu|skip)$/i.test(location.hash || ''); } catch (e) { return false; } }
  function quickStart() {
    draft = newDraft(); draft.position = 'SG'; Object.assign(draft.look, bodyFor('SG'));
    let st = null;
    try { st = sim('newCareer', { name: 'Shine', number: 23, position: 'SG', look: draft.look }); } catch (e) { console.error(e); }
    draft = null;
    if (!st) { state = null; goTitle(); return; }
    state = st; state.arrival = { tid: st.player.teamId }; save(); tab = 'today';   // no welcome cinematic either
    goHub('today');
  }
  function runSim20() {
    const S = Sim(), K = S.SAVE_KEY || 'hardwood-rise-v3', target = state.season + 20, recap = [];
    let st = state, stuck = 0, backup = false;
    try { const raw = HR.Saves.getItem(K); if (raw) { localStorage.setItem(K + '-backup-pre20', raw); backup = true; } } catch (e) { backup = false; }
    ui.innerHTML = `<div class="boot s20"><div>SIMULATING 20 SEASONS</div><small id="s20-y">${esc(state.player.name)}</small><div class="s20-bar"><i id="s20-i"></i></div><small id="s20-n">Don't close the game.</small></div>`;
    const upAll = () => { const p = st.player; for (let k = 0; k < 14; k++) {
      const ks = S.ATTR_KEYS.filter(a => p.skillPoints >= S.upgradeCost(p, a) && p.attrs[a] < S.attrCap(p, a)); if (!ks.length) break;
      ks.sort((a, b) => p.attrs[a] / S.attrCap(p, a) - p.attrs[b] / S.attrCap(p, a)); S.upgrade(st, ks[0]); } };
    const record = () => {
      const p = st.player, cs = ((p.career && p.career.seasons) || []).find(x => x.season === st.season) || {}, gp = cs.gp || 0;
      const ch = st.league.teams.find(t => (t.titles || []).indexOf(st.season) >= 0), tm = teamById(cs.teamId || p.teamId);
      recap.push({ s: st.season, y: S.yearOf ? S.yearOf(st.season) : st.season, tm: tm ? tm.abbr : '?', ovr: Math.round(S.ovr(p)), ppg: gp ? (cs.pts / gp).toFixed(1) : '-',
        res: cs.result || '', aw: (cs.awards || []).join(', '), ch: ch ? ch.abbr : '?' });
    };
    const summer = () => {
      record();
      const v = S.foOpen ? S.foOpen(st) : null;
      if (v && v.stage === 'resign') { const own = v.offers[0]; if (own && own.amt >= 0.92 * (v.marketValue || 0)) S.foAct(st, 'sign', own.tid); else S.foAct(st, 'testfa'); }
      for (let g = 0; g < 10 && st.fo && st.fo.off && st.fo.off.stage === 'fa'; g++) {
        const vv = S.foView(st) || {};
        if (vv.mine && vv.mine.fa && !vv.mine.signed && (vv.offers || []).length && vv.day >= Math.min(3, vv.days)) { const best = vv.offers.slice().sort((a, b) => b.util - a.util)[0]; S.foAct(st, 'sign', best.tid); }
        else S.foAct(st, 'wait');
      }
      st = S.startNextSeason(st) || st;
    };
    const step = () => {
      try {
        const t1 = Date.now();
        while (Date.now() - t1 < 150) {
          if (st.season >= target && st.phase !== 'offseason') return finish();
          if (st.phase === 'offseason') { summer(); continue; }
          if (S.seasonReady(st)) { S.endRegularSeason(st); continue; }
          st.player.energy = 100; upAll();
          const g = S.startGame(st);
          if (!g) { if (++stuck > 3) return finish('stuck'); continue; }
          stuck = 0; g.simToEnd();
        }
      } catch (e) { console.error('sim20', e); return finish(e); }
      const done = 20 - (target - st.season), y = $('#s20-y', ui), bar = $('#s20-i', ui);
      if (y) y.textContent = `${state.player.name} · SEASON ${st.season} · ${teamName(teamById(st.player.teamId) || myTeam())}`;
      if (bar) bar.style.width = clamp(done / 20 * 100, 2, 100) + '%';
      setTimeout(step, 0);
    };
    const finish = err => {
      state = st; if (st.player) st.arrival = { tid: st.player.teamId };   // v33: twenty seasons on, no welcome cinematic
      let ok = S.save(st);
      if (!ok && backup) { try { localStorage.removeItem(K + '-backup-pre20'); } catch (e) { /* ignore */ } backup = false; ok = S.save(st); }
      try { localStorage.setItem(SIM20, '1'); } catch (e) { /* ignore */ }
      goHub('today');
      const rows = recap.map(r => `<tr><td>${r.y}</td><td>${esc(r.tm)}</td><td class="n">${r.ovr}</td><td class="n">${r.ppg}</td><td class="l">${esc(String(r.res).toUpperCase())}${r.aw ? `<small>${esc(r.aw)}</small>` : ''}</td><td>${esc(r.ch)}</td></tr>`).join('');
      modal({ title: '20 SEASONS LATER', cls: 's20-rec', html: `<div class="m-body">${err ? 'The sim stopped early, but your career was saved where it got to. ' : ''}${ok ? '' : 'Your browser ran out of storage, so this may not stay saved. '}${backup ? 'Your career from before is kept as a backup.' : ''}</div>
        <table class="tbl s20-tbl"><thead><tr><th>YR</th><th>TM</th><th>OVR</th><th>PPG</th><th class="l">FINISH</th><th>CHAMP</th></tr></thead><tbody>${rows}</tbody></table>`, buttons: [{ label: 'LET\'S GO', value: true, cls: 'gold' }] });
    };
    setTimeout(step, 50);
  }

  // ------------------------------------------------------------------ v66 (Shine): COMMISSIONER MODE
  // "instead of being a player you're the commissioner and can sim through games, the season, edit players ... add players
  // to the draft, teams, or free agency" / "more of a creative mode ... don't make me do random bs". A league of its own
  // (its own save; a career in this browser is never touched): sim a night, a week, to the All-Star break, to the
  // playoffs, the whole season or several seasons; the summers (draft, free agency, trades) run by themselves. Tap any
  // player, EDIT, and change anything; the ADD tab makes new players for any team, free agency or the next draft.
  let cmSub = 'all', cmPos = 'ALL', cmN = 40, cmRun = null, cmBack = 'title', cmWhere = 'fa', cmQ = '', cmSort = 'mvp', cmFil = [], cmFor = null, cfNew = null;
  const CMS = () => simQ('cmStatus', state) || {};
  const isCm = () => !!(state && state.commish);
  // his places (see PLACES): the sims are at home, TEAMS, PLAYERS and ADD are one page each
  const CM_PLACES = {
    today: { lab: 'HOME', front: cmHome },
    league: { lab: 'LEAGUE', c: '#7a5cff', pages: PLACES.league.pages },
    teams: { lab: 'TEAMS', c: '#e0a63a', stage: 'gym', solo: cmTeams },
    players: { lab: 'PLAYERS', c: '#ff5a4e', stage: 'gym', solo: cmPlayers },
    add: { lab: 'ADD PLAYER', c: '#2ec4b6', stage: 'office', solo: cmAdd },
    scores: { lab: 'SCORES', c: '#2ea8ff', stage: 'league', solo: cmScores },
    tv: { lab: 'TV', c: '#ff8a1f', front: tvFront, tiles: tvTiles },
    settings: { lab: 'SETTINGS', c: '#8f88c9', stage: 'office', solo: () => soundRow() + setRow('Leave', 'The league stays saved', '<button class="btn sm teal" data-act="cmExit">EXIT</button>') + setRow('New league', 'This one is gone for good', '<button class="btn sm danger" data-act="cmNew">START OVER</button>') },
  };
  const CM_ATTRS = () => (Sim() && Sim().ATTR_KEYS) || [];
  const CM_LAB = k => ((Sim() && Sim().ATTR_LABELS) || {})[k] || k;
  function goCommish() {
    if (isCm()) { renderCm(true); return; }
    let st = null; try { st = Sim().cmLoad(); } catch (e) { st = null; }
    if (st) { enterCm(st); return; }
    modal({ title: 'COMMISSIONER MODE', html: `<div class="m-body cm-intro"><p>Run your own league. No player of yours, no chores.</p>
        <ul><li>Sim a night, a week, to the playoffs, a season, or five</li><li>Tap any player and edit him: name, age, position, ratings, potential, team</li><li>Add new players to any team, free agency, or the next draft</li></ul>
        <p class="dim">The draft, free agency and trades run by themselves every summer. Your career is not touched.</p></div>`,
      buttons: [{ label: 'CANCEL', value: false, cls: 'teal' }, { label: 'START LEAGUE', value: true, cls: 'gold' }] })
      .then(ok => {
        if (!ok) return;
        let st = null; try { st = Sim().cmNew(); } catch (e) { console.error(e); st = null; }
        if (!st) { toast('Could not start a league', 'bad'); return; }
        if (!Sim().save(st)) toast('This browser is out of storage: the league may not stay saved', 'bad');
        enterCm(st);
      });
  }
  function enterCm(st) {
    cmBack = state && state.player && !state.commish ? 'hub' : 'title';
    state = st; setPlace('today'); cmSub = 'all'; cmN = 40; cmPos = 'ALL'; cmQ = ''; cmSort = 'mvp'; cmFil = []; cmFor = 'cm';
    renderCm(true);
  }
  function exitCm() {
    if (cmRun) cmRun.stop = true;
    if (isCm()) save();
    state = null;
    if (cmBack === 'hub') { try { state = Sim().load(); } catch (e) { state = null; } if (state && state.player) { goHub('today'); return; } }
    state = null; goTitle();
  }
  function renderCm() {
    if (pendingShow()) { playAwards(); return; }
    G = null; setMode('hub'); hubKey = null;
    hubShow('cm'); cmTop(); renderTab();
  }
  const cmPhase = S => S.phase === 'regular' ? (S.allStarDue ? 'ALL-STAR BREAK' : 'REGULAR SEASON') : S.phase === 'playoffs' ? String(S.roundName || 'PLAYOFFS').toUpperCase() : 'OFFSEASON';
  function cmTop() {
    twSync();
    const el = $('#topbar', ui); if (!el) return;
    const S = CMS(), pct = S.phase === 'regular' ? S.night / Math.max(1, S.nights) : S.phase === 'playoffs' ? 0.15 + (S.round || 0) * 0.17 : 1;
    el.innerHTML = `<div class="tb-row"><div class="cm-crest">${glyph('crown', '#ffd23f')}</div>
        <div class="tb-id"><div class="tb-name">COMMISSIONER</div><div class="tb-sub">${esc(String(yr(S.season)))} · S${S.season} · <b>${esc(cmPhase(S))}</b></div></div>
        ${twBtn('')}
        <button class="btn sm" data-act="cmExit">EXIT</button></div>
      ${hubLv() !== 'home' ? '' : `<div class="cm-prog"><div class="cm-bar"><i style="width:${Math.round(clamp(pct, 0, 1) * 100)}%"></i>${S.phase === 'regular' && S.nights ? `<em style="left:${Math.round(S.allStarAt / S.nights * 100)}%" title="All-Star break"></em>` : ''}</div>
        <b class="en-num">${S.phase === 'regular' ? `${S.night}/${S.nights}` : S.phase === 'playoffs' ? 'PO' : 'OFF'}</b></div>`}${laneHTML()}`;
    renderDock();
  }
  const cmBody = keep => renderTab(keep);
  function cmRefresh(keep) { if (!isCm()) return; cmTop(); cmBody(keep); }
  // ---- HOME: tonight's games and the sim buttons
  function cmHome() {
    const S = CMS(), b = (k, lab, cls) => `<button class="btn ${cls || ''}" data-act="cmSim" data-arg="${k}">${lab}</button>`, ready = Sim().seasonReady(state), row = (...a) => `<div class="cm-sims">${a.join('')}</div>`;
    const years = row(b('s1', '1 SEASON'), b('s5', '5 SEASONS'));
    if (ready) return '<button class="btn big gold wide" data-act="endSeason">END SEASON?</button>';
    if (S.phase === 'offseason') return `<button class="btn big gold cm-next" data-act="cmSim" data-arg="next">DRAFT + FREE AGENCY<small>VIEW PICKS · START SEASON ${S.season + 1}</small></button>${years}${bracketBtn()}`;
    const tn = simQ('cmTonight', state) || [], tl = tn.filter(g => !g.done).length;
    return (S.allStarDue ? asCard() : '') + (tn.length ? `<button class="btn big coral od-sched cm-sched" data-act="cmSched"><span>SCHEDULE</span><small>${tn.length} GAME${tn.length === 1 ? '' : 'S'} TONIGHT${tl ? ' · WATCH ONE' : ''}${tn.length - tl ? ' · ' + (tn.length - tl) + ' FINAL' : ''}</small></button>` : '')
      + (S.phase === 'regular' ? row(b('week', 'SIM 7 NIGHTS'), '<button class="btn" data-act="cmMeet">MATCHUPS</button>') + row(S.night < S.allStarAt ? b('allstar', 'TO ALL-STAR') : '', b('playoffs', 'TO PLAYOFFS'), b('season', 'FINISH SEASON'))
        : row(b('round', 'FINISH ROUND', 'teal'), b('season', 'TO THE CHAMPION', 'coral')) + bracketBtn()) + years;
  }
  // ---- last night's scores and the news
  function cmScores() {
    const last = CMS().last; let board = '';
    if (last && last.allStar) board = `<div class="sec">LAST NIGHT · ALL-STAR WEEKEND</div><div class="card cm-as">${last.allStar.contest ? `<p>${glyph('star', '#ffd23f')} Three-point contest: <b>${esc(last.allStar.contest)}</b></p>` : ''}${last.allStar.mvp ? `<p>${ico('trophy', 'sm')} All-Star Game MVP: <b>${esc(last.allStar.mvp)}</b></p>` : ''}</div>`;
    else if (last && (last.games || []).length) {
      const row = g => { const A = teamById(g.a), B = teamById(g.b); if (!A || !B) return ''; const aw = g.sa > g.sb, t = (g.top || [])[aw ? 0 : 1];
        return `<div class="cm-g"><button class="cm-gt ${aw ? 'w' : ''}" data-act="teamm" data-arg="${esc(A.id)}">${logo(A, 'xs')}<b>${esc(A.abbr)}</b><em>${g.sa}</em></button>
          <button class="cm-gt ${aw ? '' : 'w'}" data-act="teamm" data-arg="${esc(B.id)}">${logo(B, 'xs')}<b>${esc(B.abbr)}</b><em>${g.sb}</em></button>
          ${t ? `<button class="cm-gp" data-act="pcid" data-arg="${esc(t[0])}">${esc(sur(t[1]))} ${t[2]} PTS</button>` : ''}</div>`; };
      board = `<div class="sec">${esc(String(last.label || '').toUpperCase())}</div><div class="card cm-board">${last.games.map(row).join('')}</div>`;
    }
    return board ? subPages('scores', [['last', 'LAST NIGHT', board], ['news', 'NEWS', pgNews()]]) : pgNews();
  }
  const sur = n => String(n || '').split(' ').slice(-1)[0];
  // Replay the actual selections without running the offseason or modifying the save.
  function cmDraft() {
    const d = state.fo && state.fo.lastDraft;
    if (!d || !d.picks || !d.picks.length) return;
    modal({ title: `${yr(d.s + 1)} DRAFT`, cls: 'cm-draft',
      html: '<div class="cm-picks"></div>', buttons: [{ label: 'BACK TO LEAGUE', cls: 'teal' }] });
    cmPick($('.modal-bg:not(.out) .cm-draft', app), 0);
  }
  function cmPick(root, index) {
    const picks = state.fo.lastDraft.picks, box = $('.cm-picks', root);
    const button = (i, label, cls = '') => `<button class="btn ${cls}" data-act="cmPick" data-arg="${i}">${label}</button>`;
    if (index === 'all') {
      box.innerHTML = picks.map((d, i) => {
        const t = teamById(d.tid);
        return (i && picks[i - 1].round === d.round ? '' : `<div class="sec">ROUND ${d.round}</div>`) +
          `<button class="cm-pick-row" data-act="cmPick" data-arg="${i}"><b>#${d.pick}</b>${logo(t, 'xs')}<span>${esc(d.name)}<small>${esc(t.abbr)} · ${esc(d.pos)}${d.from ? ` · ${esc(d.from)}` : ''} · ${d.ovr} OVR · ${d.pot} POT</small></span></button>`;
      }).join('');
    } else {
      const i = +index, d = picks[i], t = teamById(d.tid), orig = teamById(d.orig);
      const player = simQ('cmFind', state, d.pid);
      const face = player && player.p.look ? `<img class="cm-rookie" alt="" src="${portraitURL(player.p.look, kitOf(t, player.p.number))}">` : logo(t);
      box.innerHTML = `<div class="cm-selection" style="--tc:${t.primary}">
          <small>ROUND ${d.round} · PICK #${d.pick}</small>${d.gen && Cg() ? Cg().genTag : ''}
          <div>${logo(t, 'xs')} ${esc(t.city)} ${esc(t.name)}${orig && orig.id !== t.id ? ' via ' + esc(orig.abbr) : ''}</div>
          ${face}<strong>${esc(d.name)}</strong>
          <div>${esc(d.pos)} · Age ${d.age}</div>
          ${d.from && Cg() ? `<div class="dr-from">${d.u != null ? Cg().logo(d.u, 'xs') : ''}${esc(d.from)}</div>${d.s2 != null ? `<div>${Cg().stars(d.s2)}</div>` : ''}` : ''}
          <b>${d.ovr} OVR &nbsp; ${d.pot} POT</b>
        </div>
        <div class="row2">${button(i ? i - 1 : picks.length - 1, i ? 'PREVIOUS' : 'LAST PICK')}${button(i + 1 < picks.length ? i + 1 : 'all', i + 1 < picks.length ? 'NEXT PICK' : 'FINISH', 'gold')}</div>
        ${button('all', 'ALL ' + picks.length + ' PICKS', 'wide')}`;
    }
    box.parentElement.scrollTop = 0;
  }
  // ---- tonight's games (the off day's SCHEDULE): tap one to watch it live on the 3D court; the score you see counts
  function cmSchedule(focus) {
    let gs = simQ('cmTonight', state) || []; const R = records();
    if (!gs.length) { toast('No games tonight', ''); return; }
    // v137: reached with SIM TO IT, the game that was asked for is at the top
    const hot = g => !!focus && ((g.home.id === focus.a && g.away.id === focus.b) || (g.home.id === focus.b && g.away.id === focus.a)), top = gs.find(hot);
    if (top) gs = [top].concat(gs.filter(g => g !== top));
    const row = g => `<button class="od-g ${g.done ? 'done' : ''} ${hot(g) ? 'mine' : ''}" ${g.done ? '' : `data-pick="${esc(String(g.idx))}"`}>
        <span class="tip">${g.done ? 'FINAL' : Math.round(g.odds * 100) + '%<br>HOME'}</span>
        <span class="mu">${logo(g.away)}<span>${esc(g.away.abbr)}<small> ${rec(R, g.away)}</small></span><small>@</small>${logo(g.home)}<span>${esc(g.home.abbr)}<small> ${rec(R, g.home)}</small></span></span>
        <span class="st">${g.done && g.res ? `FINAL<br><b style="color:#fff">${g.res.away}-${g.res.home}</b>` : 'TAP TO<br>WATCH'}</span>
        <span class="od-bar"><i style="width:${Math.round((1 - g.odds) * 100)}%;background:${g.away.primary}"></i><i style="left:${Math.round((1 - g.odds) * 100)}%;right:0;width:auto;background:${g.home.primary}"></i></span></button>`;
    const S = CMS();
    modal({ title: "TONIGHT'S GAMES", cls: 'picker', buttons: [{ label: 'CLOSE', value: null }],
      html: `<div class="m-body" style="font-size:15px">${top ? `<b style="color:var(--gold)">${esc(top.away.abbr)} @ ${esc(top.home.abbr)} is tonight.</b> ` : ''}${esc(S.phase === 'playoffs' ? String(S.roundName || 'Playoffs') : 'Night ' + (S.night + 1) + ' of ' + S.nights)}. Tap a game to watch it live. The score you see is the real result; SIM NIGHT plays the rest.</div><div class="od-sc">${gs.map(row).join('')}</div>` })
      .then(idx => { if (idx == null) return; cmWatch(idx); });
  }
  // ---- v137 MATCHUPS (Shine: "let me pick two teams and it will tell me what dates they play each other and I can sim to it"):
  // two teams, every game they play each other this season off the league's calendar (Sim.cmMeet), and SIM TO IT:
  // the league plays every night before that game and stops on it, with tonight's schedule open so it can be watched
  let cmMf = { a: null, b: null, slot: 0 };
  function cmMatchups() {
    if (!isCm() || cmRun) return;
    if ((cmMf.a && !teamById(cmMf.a)) || (cmMf.b && !teamById(cmMf.b))) cmMf = { a: null, b: null, slot: 0 };
    if (cmMf.a && cmMf.b) cmMf.slot = null;
    modal({ title: 'MATCHUPS', cls: 'cm-mf', html: '<div class="cm-mf-box"></div>', buttons: [{ label: 'CLOSE', value: null }] })
      .then(v => { const m = String(v || '').split(':'); if (m[0] === 'to') cmSim('to:' + m[1]); else if (m[0] === 'watch') cmWatch(m[1]); });
    cmMfDraw();
  }
  function cmMfDraw() {
    const box = $('.modal-bg:not(.out) .cm-mf-box', app); if (!box) return;
    const A = cmMf.a && teamById(cmMf.a), B = cmMf.b && teamById(cmMf.b), at = cmMf.slot != null ? cmMf.slot : !A ? 0 : !B ? 1 : null, S = CMS();
    const slot = (t, i) => `<button class="cm-mf-slot ${at === i ? 'on' : ''}" data-act="cmMfSlot" data-arg="${i}" style="--tc:${t ? t.primary : 'var(--line)'}">${t ? `${logo(t)}<b>${esc(t.abbr)}</b><small>${esc(t.name)}</small>` : `<i>?</i><b>TEAM ${i + 1}</b><small>TAP TO PICK</small>`}</button>`;
    let body = '';
    if (at != null) {
      const taken = at === 0 ? cmMf.b : cmMf.a, mine = at === 0 ? cmMf.a : cmMf.b, T = (state.league.teams || []).slice().sort((x, y) => String(x.abbr).localeCompare(String(y.abbr)));
      const confs = (Sim().CONFS || []).filter(c => T.some(t => simQ('confOf', t.id) === c)), groups = confs.length > 1 ? confs.map(c => [c, T.filter(t => simQ('confOf', t.id) === c)]) : [['', T]];
      body = `<p class="cm-mf-ask">PICK ${at === 0 ? 'THE FIRST' : 'THE SECOND'} TEAM</p>` + groups.map(([c, L]) => `${c ? `<div class="sec">${esc(String(c).toUpperCase())}</div>` : ''}<div class="cm-mf-grid">${L.map(t =>
        `<button class="cm-mf-t ${t.id === mine ? 'on' : ''}" ${t.id === taken ? 'disabled' : `data-act="cmMfPick" data-arg="${esc(t.id)}"`} style="--tc:${t.primary}">${logo(t)}<b>${esc(t.abbr)}</b></button>`).join('')}</div>`).join('');
    } else {
      const M = simQ('cmMeet', state, A.id, B.id) || { games: [], from: 0 }, tn = S.phase === 'regular' ? (simQ('cmTonight', state) || []) : [];
      const res = g => { if (g.hs != null) return { h: g.hs, a: g.as }; const x = g.tonight && tn.find(q => q.done && q.res && q.home.id === g.home && q.away.id === g.away); return x ? { h: x.res.home, a: x.res.away } : null; };
      let wa = 0, wb = 0; M.games.forEach(g => { const r = res(g); if (r) { if ((g.home === A.id) === (r.h > r.a)) wa++; else wb++; } });
      const left = M.games.filter(g => !g.played && !res(g)).length;
      const lead = wa === wb ? (left ? 'TIED ' : 'SPLIT ') : esc((wa > wb ? A : B).abbr) + (left ? ' UP ' : ' WON ');
      const head = `${M.games.length} GAME${M.games.length === 1 ? '' : 'S'}${M.from ? ' ON THE CALENDAR' : ' THIS SEASON'}${wa + wb ? ' · ' + lead + Math.max(wa, wb) + '-' + Math.min(wa, wb) : ''}`;
      const rows = M.games.map(g => {
        const H = teamById(g.home), V = teamById(g.away), d = g.date, r = res(g), live = g.tonight && tn.find(q => !q.done && q.home.id === g.home && q.away.id === g.away);
        const right = r ? `<span class="fin">FINAL<b>${r.a}-${r.h}</b></span>` : g.played ? '<span class="fin">PLAYED</span>'
          : live ? `<button class="btn sm gold" data-pick="watch:${esc(String(live.idx))}">WATCH</button>` : S.phase === 'regular' ? `<button class="btn sm gold" data-pick="to:${g.week - 1}">SIM TO IT</button>` : '';
        return `<div class="cm-mf-g ${r || g.played ? 'done' : g.tonight ? 'now' : ''}"><span class="when"><b>${esc(d.mon.toUpperCase())} ${d.d}</b><small>${g.tonight && !r ? 'TONIGHT' : esc(d.day.toUpperCase())} · NIGHT ${g.week}</small></span>
          <span class="mu">${logo(V)}<b class="${r && r.a > r.h ? 'w' : ''}">${esc(V.abbr)}</b><small>@</small>${logo(H)}<b class="${r && r.h > r.a ? 'w' : ''}">${esc(H.abbr)}</b></span>${right}</div>`;
      }).join('');
      const note = S.phase !== 'regular' ? 'The regular season is over. These are the games they played.' : !left ? (M.games.length ? 'They have played all their games this season.' : '')
        : `SIM TO IT plays every night before the game and stops there, so you can watch it.${S.allStarDue ? ' The All-Star weekend is simmed on the way.' : ''}`;
      body = `<div class="sec">${head}</div><div class="cm-mf-list">${rows || `<div class="card dim center">They do not play each other in what is left of this season.</div>`}</div>
        ${note ? `<p class="dim sm center">${note}</p>` : ''}${M.from ? `<p class="dim sm center">This league's calendar starts at night ${M.from + 1}: games before it are not listed.</p>` : ''}`;
    }
    box.innerHTML = `<div class="cm-mf-top">${slot(A, 0)}<em>VS</em>${slot(B, 1)}</div>${body}`;
    box.parentElement.scrollTop = 0;
  }
  function cmMfPick(id) {
    const at = cmMf.slot != null ? cmMf.slot : !cmMf.a ? 0 : 1;
    if (at === 0) cmMf.a = id; else cmMf.b = id;
    cmMf.slot = !cmMf.a ? 0 : !cmMf.b ? 1 : null;
    cmMfDraw();
  }
  function cmWatch(idx) {
    const x = (simQ('cmTonight', state) || []).find(q => String(q.idx) === String(idx)); if (!x || x.done) return;
    let s = null; try { s = sim('exhibition', state, x.home.id, x.away.id, true); } catch (e) { console.warn(e); }
    if (!s) { toast('That game cannot be shown', 'bad'); return; }
    G = { s, exh: true, cmWatch: String(idx), speed: store.get('hr_speed') === '2' ? 2 : 1, ended: false, paused: false, feed: [] };
    G.skipP = new Promise(r => { G.skipR = r; });
    setMode('game');
    scene('setCamMode', camMode());
    scene('onCue', (type, c) => onCourtCue(G, type, c));
    scene('setScene', 'arena', { look: state.player.look, kit: kitOf(s.my, 0), oppKit: kitOf(s.opp, 0), team: s.my, opp: s.opp, lineups: s.lineups });
    if (!startLive(G)) { G = null; toast('Watching needs the 3D court (WebGL)', 'bad'); renderCm(true); return; }
    Snd.play('whistle');
  }
  // the sims run in short slices so the screen stays alive; STOP keeps everything played so far
  function cmSim(kind) {
    if (cmRun || !isCm() || pendingShow()) return;
    const S0 = CMS(), target = kind === 's1' ? S0.season + 1 : kind === 's5' ? S0.season + 5 : null;
    const to = /^to:\d+$/.test(String(kind)) ? +String(kind).slice(3) : null;   // v137: to the night of one game (nights played before it)
    let nights = 0, stuck = 0, champ = null, err = null;
    const key = () => { const S = CMS(); return S.season + ':' + S.phase + ':' + S.n + ':' + S.round + ':' + (state.playoff && state.playoff.pis); };
    const done = () => {
      const S = CMS();
      if (!target && kind !== 'season' && Sim().seasonReady(state)) return true;
      if (target) return S.season >= target && S.phase === 'regular';
      if (to != null) return S.season !== S0.season || S.phase !== 'regular' || (S.night >= to && !S.allStarDue);
      if (kind === 'night') return nights >= 1;
      if (kind === 'week') return nights >= 7 || S.phase !== S0.phase;
      if (kind === 'allstar') return S.allStarDue || S.phase !== 'regular';
      if (kind === 'playoffs') return S.phase !== 'regular';
      if (kind === 'round') return S.phase !== 'playoffs' || S.round !== S0.round;
      if (kind === 'season') return S.phase === 'offseason';
      if (kind === 'next') return S.phase === 'regular';
      return true;
    };
    const long = kind !== 'night';
    cmRun = { stop: false };
    if (long) {
      const ov = document.createElement('div'); ov.className = 'cm-run'; ov.id = 'cm-run';
      ov.innerHTML = `<div class="cm-run-box"><b>SIMULATING</b><small id="cm-run-t">SEASON ${S0.season}</small><div class="s20-bar"><i id="cm-run-i"></i></div><button class="btn sm" data-act="cmStop">STOP</button></div>`;
      app.appendChild(ov);
    }
    const finish = async () => {
      if (!Sim().save(state) || !await HR.Saves.flush()) err = new Error('League not saved. Check device storage.');
      const ov = $('#cm-run', app); if (ov) ov.remove();
      const stopped = cmRun && cmRun.stop;
      cmRun = null;
      if (err) toast('The sim stopped: ' + err.message, 'bad');
      else if (champ) { const c = teamById(champ); if (c) toast(`${c.city} ${c.name} win the title!`, 'good'); }
      cmRefresh();
      if (to != null && !err && !stopped) { const S = CMS(); if (S.phase === 'regular' && S.night === to && !S.allStarDue && cmMf.a && cmMf.b) cmSchedule({ a: cmMf.a, b: cmMf.b }); }
      if (!err && (kind === 'next' || kind === 's1') && state.season > S0.season) { const V = simQ('foLottery', state, true); if (V && !V.seen && V.season === state.season - 1) await lotteryShow(true, 'TO THE DRAFT'); cmDraft(); }
    };
    const step = () => {
      const t1 = Date.now();
      try {
        while (Date.now() - t1 < 110) {
          if (!cmRun || cmRun.stop || done()) return finish();
          const k = key();
          if (state.phase === 'offseason') { if (kind === 'next' || target) Sim().cmOffseason(state); else return finish(); }
          else { const r = Sim().cmNight(state, { noSave: true, autoEnd: !!target || kind === 'season' }); nights++; if (r && r.champion) champ = r.champion; }
          if (key() === k) { if (++stuck > 2) return finish(); } else stuck = 0;
        }
      } catch (e) { console.error('commissioner sim', e); err = e; return finish(); }
      const S = CMS(), t = $('#cm-run-t', app), bar = $('#cm-run-i', app);
      if (t) t.textContent = `SEASON ${S.season} · ${cmPhase(S)}${S.phase === 'regular' ? ` · NIGHT ${S.night}/${S.nights}` : ''}`;
      if (bar) { const f = to != null ? (S.night - S0.night) / Math.max(1, to - S0.night) : target ? (S.season - S0.season + (S.phase === 'regular' ? S.night / Math.max(1, S.nights) * 0.6 : S.phase === 'playoffs' ? 0.8 : 0.95)) / (target - S0.season) : S.phase === 'regular' ? S.night / Math.max(1, S.nights) : 0.9; bar.style.width = clamp(f * 100, 3, 100) + '%'; }
      setTimeout(step, 0);
    };
    setTimeout(step, long ? 40 : 0);
  }
  // ---- TEAMS: every team, tap for its roster (and from there any player's card)
  function cmTeams() {
    const R = records(), T = (state.league.teams || []).slice().sort((a, b) => (b.rating || 0) - (a.rating || 0));
    return `<div class="sec">30 TEAMS · BY RATING</div>
      <div class="cm-teams">${T.map(t => `<button class="cm-tm" data-act="teamm" data-arg="${esc(t.id)}" style="--tc:${t.primary}">${logo(t)}<span><b>${esc(t.abbr)}</b><small>${esc(t.name)}</small></span><em>${Math.round(t.rating || 0)}<small>${rec(R, t)}</small></em></button>`).join('')}</div>
      <p class="dim sm center">Tap a team for its roster. Tap a player, then EDIT to change or move him. ADD PLAYER, two swipes from home, makes new players.</p>`;
  }
  // ---- PLAYERS: everybody in the league, free agents, the commissioner's draft prospects
  // v141 (Shine: "search for any player and also search players from highest to lowest attribute"): SORT BY lists every
  // rating on a player's card (read from the sim's own lists, so a new rating shows up by itself), best first. A name
  // or nickname looks through everybody, wherever he plays; his number is his rank in the league at what it is sorted by.
  const CM_MORE = [['speed', 'Speed', 'SPEED'], ['strength', 'Strength', 'STR'], ['ath', 'Athleticism', 'ATH'], ['iq', 'Basketball IQ', 'IQ'], ['itg', 'Intangibles', 'INTG']];
  const CM_TOP = [['mvp', 'MVP rating', 'MVP'], ['ovr', 'Overall', 'OVR']];
  const cmSortLab = k => { const m = CM_TOP.concat(CM_MORE).find(x => x[0] === k); return m ? { full: m[1], box: m[2] } : { full: ALAB(k), box: SHORT[k] || ALAB(k).slice(0, 6).toUpperCase() }; };
  function cmRate(p, k) {
    let v;
    if (k === 'ovr') v = ovrOf(p);
    else if (k === 'speed' || k === 'strength') v = physOf(p.look, attrsOf(p), p.pos, athOff(p))[k];
    else if (k === 'ath' || k === 'iq') v = TLS() ? TLS().of(p)[k] : null;
    else if (k === 'itg') v = (simQ('intangibles', state, p.id) || {}).v;
    else v = attrsOf(p)[k];
    return v == null || isNaN(+v) ? null : Math.round(+v);
  }
  const cmFold = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // v172 (Shine: "in career mode let you be able to filter players by attribute and ovr"): the career has this page too
  // (LEAGUE > PLAYERS), with your own player in the list. A filter is { k: a rating from SORT BY, lo, hi }; a player has to
  // pass all of them. Filters only hide rows: the number on a row stays his rank in the league.
  const CF_LO = 25, CF_HI = 99;
  function cmEverybody(where) {
    const L = simQ('cmList', state, where) || [], me = !isCm() && (!where || where === 'team') ? simQ('findPlayer', state, 'me') : null;
    if (me) L.push({ p: me, t: myTeam(), where: 'team' });
    return L;
  }
  const cfText = f => f.lo <= CF_LO ? `${f.hi} or less` : f.hi >= CF_HI ? f.lo + '+' : f.lo === f.hi ? String(f.lo) : f.lo + '-' + f.hi;
  const cfPass = (p, F) => F.every(f => { const v = cmRate(p, f.k); return v != null && v >= f.lo && v <= f.hi; });
  const cmWhereNow = () => cmFold(cmQ) ? undefined : cmSub === 'all' ? 'team' : cmSub;
  function cmFilBar() {
    return `<div class="cm-fil">${cmFil.map((f, i) => `<span class="cf-chip"><button type="button" data-act="cmFilAdd" data-arg="${i}" aria-label="Change the ${esc(cmSortLab(f.k).full)} filter">${esc(cmSortLab(f.k).full)} <b>${cfText(f)}</b></button><button type="button" class="cf-x" data-act="cmFilDel" data-arg="${i}" aria-label="Remove the ${esc(cmSortLab(f.k).full)} filter">✕</button></span>`).join('')}
      <button type="button" class="btn sm cf-add" data-act="cmFilAdd">+ FILTER${cmFil.length ? '' : ' BY RATING'}</button>${cmFil.length > 1 ? '<button type="button" class="btn sm cf-add" data-act="cmFilClr">CLEAR</button>' : ''}</div>`;
  }
  const cmRateKeys = () => { const G = AGROUPS(); return [[null, ['ovr']]].concat(Object.keys(G).map(g => [g, G[g]]), [['Physical and mental', CM_MORE.map(x => x[0])]]); };
  // make a filter, or change one: pick a rating, set the lowest and the highest number. The button counts who is left
  async function cmFilAdd(at) {
    const i = at === undefined || at === '' ? -1 : +at, was = cmFil[i], used = cmFil.map(f => f.k), keys = cmRateKeys(), all = [].concat(...keys.map(x => x[1]));
    const k0 = was ? was.k : !used.includes(cmSort) && all.includes(cmSort) ? cmSort : all.find(k => !used.includes(k)) || 'ovr';
    cfNew = { k: k0, lo: was ? was.lo : 80, hi: was ? was.hi : CF_HI, i, vals: null };
    const opt = k => `<option value="${k}" ${k === k0 ? 'selected' : ''} ${k !== k0 && used.includes(k) ? 'disabled' : ''}>${esc(cmSortLab(k).full)}</option>`;
    const row = (id, lab) => `<div class="cf-row"><div class="cf-top"><span>${lab}</span><button type="button" class="btn sm" data-act="cfStep" data-arg="${id}:-1" aria-label="${lab}, one less">−</button><b id="cf-${id}-v"></b><button type="button" class="btn sm" data-act="cfStep" data-arg="${id}:1" aria-label="${lab}, one more">+</button></div>
      <input type="range" id="cf-${id}" min="${CF_LO}" max="${CF_HI}" step="1" value="${cfNew[id]}" aria-label="${lab}"></div>`;
    const done = modal({ title: was ? 'CHANGE FILTER' : 'FILTER PLAYERS', cls: 'cf', buttons: [{ label: 'CANCEL', value: null }, { label: 'SHOW', value: true, cls: 'gold' }],
      html: `<label class="cm-sort"><small>RATING</small><select id="cf-k">${keys.map(([g, K]) => g ? `<optgroup label="${esc(g)}">${K.map(opt).join('')}</optgroup>` : K.map(opt).join('')).join('')}</select></label>${row('lo', 'At least')}${row('hi', 'At most')}` });
    cfDraw();
    const ok = await done, f = cfNew; cfNew = null; if (!ok || !f) return;
    const F = { k: f.k, lo: f.lo, hi: f.hi }; if (i >= 0) cmFil[i] = F; else cmFil.push(F);
    cmN = 40; cmBody(true);
  }
  function cfSet(id, v) {
    if (!cfNew) return; v = clamp(Math.round(+v), CF_LO, CF_HI); cfNew[id] = v;
    if (cfNew.lo > cfNew.hi) cfNew[id === 'lo' ? 'hi' : 'lo'] = v;   // one pushes the other
    cfDraw();
  }
  function cfDraw() {
    const M = $('.modal.cf', app), f = cfNew; if (!M || !f) return;
    if (!f.vals) {   // who the rest of the page leaves, and his number: read once for each rating
      const rest = cmFil.filter((x, i) => i !== f.i), w = cmFold(cmQ).split(' ').filter(Boolean);
      f.vals = cmEverybody(cmWhereNow()).filter(x => (cmPos === 'ALL' || x.p.pos === cmPos) && cmNamed(x.p, w) && cfPass(x.p, rest)).map(x => cmRate(x.p, f.k));
    }
    ['lo', 'hi'].forEach(id => { $('#cf-' + id, M).value = f[id]; $(`#cf-${id}-v`, M).textContent = f[id]; });
    const n = f.vals.filter(v => v != null && v >= f.lo && v <= f.hi).length; $('[data-mi="1"]', M).textContent = `SHOW ${n} PLAYER${n === 1 ? '' : 'S'}`;
  }
  const cmNamed = (p, w) => { if (!w.length) return true; const n = ' ' + cmFold(p.name) + ' ' + cmFold(p.nickname); return w.every(t => n.includes(' ' + t)); };
  function cmRanked(where) {
    const M = {}; if (cmSort === 'mvp') (simQ('mvpBoard', state) || []).forEach(r => { M[r.id] = r; });   // nobody without a team is in the race: his row shows his overall
    const L = cmEverybody(where).filter(x => cmPos === 'ALL' || x.p.pos === cmPos).map(x => cmSort === 'mvp' ? { ...x, mvp: M[x.p.id], v: M[x.p.id] ? M[x.p.id].v : null } : { ...x, v: cmRate(x.p, cmSort) });
    const n = v => v == null ? -1 : v;
    return L.sort((a, b) => n(b.v) - n(a.v) || ovrOf(b.p) - ovrOf(a.p));
  }
  function cmPlayers() {
    const cm = isCm(), who = cm ? 'cm' : 'me'; if (cmFor !== who) { cmFor = who; cmSub = 'all'; cmPos = 'ALL'; cmN = 40; cmQ = ''; cmSort = cm ? 'mvp' : 'ovr'; cmFil = []; }   // the career and the commissioner's league each start clean
    const S = cm ? CMS() : { fa: ((state.fo && state.fo.pool) || []).length }; if (!cm && !S.fa) cmSub = 'all';   // a career has free agents in the summer, and no list for them the rest of the year
    const q = cmFold(cmQ), on = k => !q && cmSub === k ? 'on' : '', opt = ([k, lab]) => `<option value="${k}" ${cmSort === k ? 'selected' : ''}>${esc(lab)}</option>`, G = AGROUPS();
    const sub = !cm && !S.fa ? '' : `<div class="subtabs snav"><button class="btn sm ${on('all')}" data-act="cmSub" data-arg="all">LEAGUE</button><button class="btn sm ${on('fa')}" data-act="cmSub" data-arg="fa">FREE AGENTS${S.fa ? ' · ' + S.fa : ''}</button>${cm ? `<button class="btn sm ${on('draft')}" data-act="cmSub" data-arg="draft">DRAFT${S.adds ? ' · ' + S.adds : ''}</button>` : ''}</div>`;
    const find = `<div class="cm-find"><label class="cm-q ${cmQ ? 'has' : ''}"><i class="tw-mag"></i><input id="cm-q" type="search" maxlength="30" placeholder="Search any player" aria-label="Search any player" value="${esc(cmQ)}" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"><button type="button" class="cm-qx" data-act="cmQClr" aria-label="Clear the search">✕</button></label>
      <label class="cm-sort"><small>SORT BY</small><select id="cm-sort">${CM_TOP.map(opt).join('')}${Object.keys(G).map(g => `<optgroup label="${esc(g)}">${G[g].map(k => opt([k, ALAB(k)])).join('')}</optgroup>`).join('')}<optgroup label="Physical and mental">${CM_MORE.map(opt).join('')}</optgroup></select></label></div>`;
    const posBar = `<div class="cm-pos">${['ALL', 'PG', 'SG', 'SF', 'PF', 'C'].map(p => `<button class="btn sm ${cmPos === p ? 'on' : ''}" data-act="cmPos" data-arg="${p}">${p}</button>`).join('')}</div>`;
    return `${sub}${find}${posBar}${cmFilBar()}<div id="cm-plist">${cmPlayerList()}</div>`;
  }
  function cmPlayerList() {
    const q = cmFold(cmQ), lab = cmSortLab(cmSort), box = v => cmSort === 'ovr' || cmSort === 'mvp' ? null : { v, lab: lab.box };
    let L = cmRanked(cmWhereNow()), rank = 0; const cm = isCm(), also = cmFil.map(f => f.k).filter(k => k !== 'ovr' && k !== cmSort);   // the row shows what it was filtered by
    L.forEach(x => { if (x.where === 'team') x.rank = ++rank; });
    if (q) { const w = q.split(' '); L = L.filter(x => cmNamed(x.p, w)); }
    if (cmFil.length) L = L.filter(x => cfPass(x.p, cmFil));
    const rows = L.slice(0, cmN).map((x, i) => personRow(x.p, x.t, x.where === 'team' ? x.rank : q || cmSort === 'ovr' || cmSort === 'mvp' ? undefined : i + 1, null, { box: box(x.v), mvp: x.mvp, also: also.map(k => [cmSortLab(k).box, cmRate(x.p, k)]), from: q ? { fa: 'Free agent', draft: 'Next draft' }[x.where] : '' })).join('');
    const empty = cmFil.length ? `No ${cmPos === 'ALL' ? 'player' : cmPos} ${q ? `called “${esc(cmQ.trim())}” ` : ''}fits ${cmFil.length > 1 ? 'all of these filters' : 'this filter'}.` : q ? `No ${cmPos === 'ALL' ? 'player' : cmPos} called “${esc(cmQ.trim())}”.`
      : cmSub === 'fa' && !cm ? 'No free agents right now.' : cmSub === 'fa' ? 'No free agents right now. Release anyone to free agency from his card (EDIT), or make one in the ADD tab. Teams bid on free agents every summer.'
      : cmSub === 'draft' ? 'No prospects of yours yet. Make one in the ADD tab: he joins the generated class at the next draft and a team picks him.' : 'Nobody here.';
    const note = q ? '' : cmSub === 'draft' && L.length ? '<p class="dim sm center">These prospects join the generated class at the next draft (after the playoffs). Anyone not picked becomes a free agent.</p>'
      : cmSub === 'fa' && L.length && cm ? '<p class="dim sm center">AI teams sign free agents in the summer. To sign one now, open his card, EDIT and pick a team.</p>' : '';
    const title = `${q || cmFil.length ? `${L.length} FOUND · ` : cmSort === 'mvp' ? 'BEST PLAYERS · ' : ''}${esc(lab.full.toUpperCase())}${q || cmFil.length || cmSort !== 'mvp' ? ', HIGH TO LOW' : ''}`;
    const head = !L.length || (!q && !cmFil.length && cmSort === 'ovr') || (cmSort === 'mvp' && !L.some(x => x.mvp)) ? '' : cmSort === 'mvp' ? mvpHead(title) : `<div class="sec">${title}</div>`;
    return `${note}${head}<div class="plist tight">${rows || `<div class="card dim center">${empty}</div>`}</div>
      ${L.length > cmN ? `<button class="btn wide" data-act="cmMore">SHOW MORE · ${L.length - cmN}</button>` : ''}`;
  }
  // typing only redraws the list, so the keyboard stays up
  document.addEventListener('input', e => {
    if (e.target && /^cf-(lo|hi)$/.test(e.target.id)) { cfSet(e.target.id.slice(3), e.target.value); return; }
    if (!e.target || e.target.id !== 'cm-q') return;
    if (!cmFold(cmQ) && cmPos !== 'ALL') { cmPos = 'ALL'; $$('.cm-pos .btn', ui).forEach(b => b.classList.toggle('on', b.dataset.arg === 'ALL')); }   // a new search looks at every position
    cmQ = e.target.value; cmN = 40;
    e.target.closest('.cm-q').classList.toggle('has', !!cmQ);
    $$('.snav [data-act="cmSub"]', ui).forEach(b => b.classList.toggle('on', !cmFold(cmQ) && b.dataset.arg === cmSub));
    $('#cm-plist', ui).innerHTML = cmPlayerList();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'cm-q') e.target.blur(); });
  document.addEventListener('change', e => { if (e.target && e.target.id === 'cf-k' && cfNew) { cfNew.k = e.target.value; cfNew.vals = null; cfDraw(); Snd.play('tick'); } });
  document.addEventListener('change', e => { if (e.target && e.target.id === 'cm-sort') { cmSort = e.target.value; cmN = 40; $('#cm-plist', ui).innerHTML = cmPlayerList(); Snd.play('tick'); } });
  function cmSkills(view, button) {
    const box = button.closest('.cm-skills');
    $$('.cm-switch button', box).forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    $$('[data-ratings]', box).forEach(panel => { panel.hidden = panel.dataset.ratings !== view; });
    if (view === 'cmCaps') {
      $$('[data-group="attrs"]', box).forEach(input => {
        const note = $('[data-now="' + input.dataset.cm + '"]', box);
        note.textContent = input.value;
      });
    }
  }
  // v88 the age his ratings start to drop, on his card
  function cmDecline(p) {
    const d = simQ('declineAge', state, p); if (!d) return '';
    const n = d.at - p.age, when = d.on ? (n === 0 ? 'He\'s regressing now' : `Regressing since he was ${d.at}`) : `In ${n} year${n === 1 ? '' : 's'}`;
    return `<div class="pc-decl ${d.on ? 'on' : ''}"><b>${d.at}</b><span><small>REGRESSION AGE${d.set ? ' · SET BY YOU' : ''}</small>${esc(when)}</span></div>`;
  }
  function cmDetails(p) {
    const l = p ? p.look : {}, phys = p ? physOf({ ...l, cmSpeed: null, cmStrength: null }, p.attrs, p.pos, athOff(p)) : {};
    const tends = p ? TND().natural(p) : {}, years = p && FOc() && FOc().yearsLeft(state, p.ct);
    const label = (text, control, now) => `<label class="cm-f ${text === 'Origin' || text === 'Nickname' ? 'full' : ''}"><small>${esc(text.toUpperCase())}${now ? `<span data-now="${now}"></span>` : ''}</small>${control}</label>`;
    const num = (key, text, v, min = 25, max = 99, group = '', auto, now) => label(text,
      `<input type="number" inputmode="numeric" data-cm="${key}" data-group="${group}" min="${min}" max="${max}" value="${esc(v)}" placeholder="Auto${auto == null ? '' : ' · ' + auto}">`, now);
    const select = (key, text, v, options, group = '') => label(text, `<select data-cm="${key}" data-group="${group}">
      ${v == null ? '<option value="">Auto</option>' : ''}${options.map(([id, name]) => `<option value="${esc(id)}" ${id === v ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select>`);
    const section = (title, fields, hint, open) => `<details class="full cm-detail" ${open ? 'open' : ''}><summary>${title}</summary>
      ${hint ? `<p class="sm dim">${hint}</p>` : ''}<div class="cm-attrs">${fields}</div></details>`;
    const skillName = k => ({ inside: 'Inside', perD: 'Perim D', intD: 'Interior D', pass: 'Passing', three: '3PT Shot' })[k] || CM_LAB(k);
    const colors = ['Black', 'Brown', 'Chestnut', 'Caramel', 'Blond', 'Red', 'Silver', 'Blue'];
    const gear = [['#f4f1ff','White'], ['#14122b','Black'], ['#ff5a4e','Red'], ['#2ec4b6','Teal'], ['#ffd23f','Gold'], ['#3a6df0','Blue'], ['#8e44ad','Purple'], ['#e8702a','Orange'], ['#1f9e6e','Green']];
    const dc = p ? simQ('declineAge', state, p) : null, dr = Sim().CM_DECL;
    return `<label class="cm-f full"><small>REGRESSION AGE</small><input type="number" inputmode="numeric" data-cm="declAge" data-group="" min="${dr[0]}" max="${dr[1]}" value="${dc && dc.set ? dc.at : ''}" placeholder="Auto${dc ? ' · ' + dc.auto : ' · 32 to 36'}"></label>
      <p class="dim sm full">The age his ratings start to drop, ${dr[0]}–${dr[1]}. Clear it for Auto: 32 to 36, later with high compassion.</p>` +
      label('Nickname', `<input data-cm="nickname" maxlength="24" value="${esc(p && p.nickname)}" placeholder="Optional">`) +
      select('origin', 'Origin', p && p.origin, ORI().LIST.map(o => [o.id, o.name])) +
      section('BUILD & PHYSICALS',
        num('number', 'Jersey #', p && p.number, 0) +
        select('height', 'Height', l.heightIn, Array.from({length: 21}, (_, i) => [68 + i, ht(68 + i)])) +
        num('weight', 'Weight (lb)', l.weightLb, 160, 300) + num('wingspan', 'Wingspan (in)', l.wingspanIn, 66, 98) +
        num('speed', 'Speed', l.cmSpeed, 25, 99, '', phys.speed) + num('strength', 'Strength', l.cmStrength, 25, 99, '', phys.strength) +
        num('ath', 'Athleticism', p && p.ath) + num('iq', 'Basketball IQ', p && p.iq),
        'Athleticism decides how far he can go past his potential, IQ how fast he gets there. Weight 160–300 lb. Wingspan can run from 2 inches shorter to 10 inches longer than height. Set speed and strength from 25–99 or clear for Auto.', true) +
      `<details class="full cm-detail cm-skills" ${p ? 'open' : ''}><summary>SKILLS</summary>
        <div class="cm-switch" role="group" aria-label="Skill ratings">
          <button type="button" data-act="cmSkills" data-arg="attrs" aria-pressed="true">CURRENT</button>
          <button type="button" data-act="cmSkills" data-arg="cmCaps" aria-pressed="false">POTENTIAL</button>
        </div>
        <div data-ratings="attrs"><p class="sm dim">Set ratings from 25–99. Individual edits apply after OVR and can change it.</p>
          <div class="cm-attrs">${CM_ATTRS().map(k => num(k, skillName(k), p && p.attrs[k], 25, 99, 'attrs')).join('')}</div>
        </div>
        <div data-ratings="cmCaps" hidden><p class="sm dim">Gold shows current ratings. Set ceilings up to 99, at least as high as current ratings. Clear for Auto.</p>
          <div class="cm-attrs">${CM_ATTRS().map(k => num(k, skillName(k), p && p.cmCaps && p.cmCaps[k], 25, 99, 'cmCaps',
            p ? Math.max(p.attrs[k], p.peak ? p.peak[k] : Sim().capWithOrigin(p.look, k, p.pos, p.origin)) : null, k)).join('')}</div>
        </div>
      </details>` +
      section('PERSONALITY', Sim().TRAIT_KEYS.map(k => num(k, k, p && p.traits && p.traits[k], 25, 99, 'traits')).join('') + num('loyalty', 'loyalty', p && LOY().of(p)), 'Traits range from 25–99. Loyalty: how much less he takes to stay, and whether he ever asks out.') +
      section('TENDENCIES', TND().KEYS.map(k => num(k.id, k.label, p && p.tendOv && p.tendOv[k.id], 0, 100, 'tendOv', tends && tends[k.id])).join(''),
        'Set each tendency from 0–100. Clear a value to follow the player’s natural style.') +
      section('BADGES', BDG().LIST.map(b => { const nt = p ? BDG().natural(p)[b.id] || 0 : null, ov = p && p.bdOv && p.bdOv[b.id] != null ? String(p.bdOv[b.id]) : '', nm = t => b.gene ? (t ? 'Has it' : 'No') : t ? BDG().TIERS[t].n : 'None';
        return label(b.name, `<select data-cm="${b.id}" data-group="bdOv"><option value="" ${ov === '' ? 'selected' : ''}>Auto${nt == null ? '' : ' · ' + nm(nt)}</option>${(b.gene ? [0, 1] : [0, 1, 2, 3, 4]).map(t => `<option value="${t}" ${ov === String(t) ? 'selected' : ''}>${nm(t)}</option>`).join('')}</select>`); }).join(''),
        'Auto follows his ratings. Set one and it stays, whatever his ratings do.') +
      section('TEAM CONTRACT', num('salary', 'Salary ($K)', years ? p.ct.amt : null, 1500, 60000) +
        num('years', 'Years left', years || null, 1, 5), 'For team rosters only. Enter annual pay in thousands (1500–60000, rounded to the nearest 50) and 1–5 years.') +
      section('APPEARANCE', select('skin', 'Skin tone', l.skin, Array.from({length: 6}, (_, i) => [i, 'Tone ' + (i + 1)])) +
        select('hair', 'Hair', l.hair, Sim().HAIRS.map(h => [h, LKS() ? LKS().NAMES.hair[h] : h])) +
        select('hairColor', 'Hair color', l.hairColor, Sim().HAIR_COLORS.map((c, i) => [c, colors[i]])) +
        select('fh', 'Facial hair', p ? lookVal(l, 'fh') : null, lookOpts('fh')) +
        select('head', 'Head shape', p ? l.head | 0 : null, lookOpts('head')) + select('nose', 'Nose', p ? l.nose | 0 : null, lookOpts('nose')) + select('tat', 'Tattoos', p ? l.tat | 0 : null, lookOpts('tat')) +
        select('headband', 'Headband', p ? l.headband || 'none' : null, [['none','Off'], ...gear]) +
        select('hbs', 'Headband style', p ? l.hbs | 0 : null, lookOpts('hbs')) + select('shoes', 'Shoes', l.shoes, gear) +
        LKS().GK.map(k => { const v = p ? lookVal(l, 'g_' + k) : null, o = lookOpts('g_' + k).map(q => [q[0] || 'none', q[1]]); if (v && !o.some(q => q[0] === v)) o.push([v, 'Now']); return select(k, LKS().NAMES.gear[k], p ? v || 'none' : null, o, 'gear'); }).join(''),
        'Hair, beard and gear you change here stay the way you set them. Only his age keeps showing.');
  }
  function cmRead(box, changes) {
    $$('[data-cm]', box).forEach(el => {
      const { cm, group } = el.dataset;
      const initial = el.tagName === 'SELECT' ? Array.from(el.options).find(o => o.defaultSelected)?.value || '' : el.defaultValue;
      if (el.value === initial) return;
      if (el.value === '' && !['nickname', 'speed', 'strength', 'declAge'].includes(cm) && group !== 'tendOv' && group !== 'cmCaps' && group !== 'bdOv') return;
      const target = group ? (changes[group] || (changes[group] = {})) : changes;
      target[cm] = el.type === 'number' ? (el.value === '' ? null : +el.value) : el.value;
    });
  }
  // ---- ADD: a new player for a team, free agency or the next draft
  function cmAdd() {
    const T = (state.league.teams || []).slice().sort((a, b) => (a.city + a.name).localeCompare(b.city + b.name));
    const opt = (v, lab, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(lab)}</option>`;
    const where = `<select id="cma-where">${opt('fa', 'Free agency', cmWhere === 'fa')}${opt('draft', 'Next draft class', cmWhere === 'draft')}<optgroup label="Teams">${T.map(t => opt(t.id, t.city + ' ' + t.name, cmWhere === t.id)).join('')}</optgroup></select>`;
    const num = (id, v, min, max) => `<input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${v}">`;
    return `<div class="sec">NEW PLAYER</div>
      <div class="card cm-form">
        <label class="cm-f full"><small>NAME</small><input id="cma-name" maxlength="24" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Leave empty for a random name"></label>
        <label class="cm-f"><small>POSITION</small><select id="cma-pos">${['PG', 'SG', 'SF', 'PF', 'C'].map(p => opt(p, p, p === 'SF')).join('')}</select></label>
        <label class="cm-f"><small>AGE</small>${num('cma-age', cmWhere === 'draft' ? 19 : 24, 17, 45)}</label>
        <label class="cm-f"><small>OVR</small>${num('cma-ovr', cmWhere === 'draft' ? 64 : 75, 40, 99)}</label>
        <label class="cm-f"><small>OVR POTENTIAL</small>${num('cma-pot', cmWhere === 'draft' ? 88 : '', 40, 99)}</label>
        <label class="cm-f full"><small>ADD TO</small>${where}</label>
        <p class="dim sm full">Potential is optional: a young player with a potential grows toward it each summer. Empty means a normal career arc.</p>
        ${cmDetails(null)}
        <button class="btn gold wide full" data-act="cmCreate">CREATE PLAYER</button>
      </div>`;
  }
  function cmCreateAct() {
    const v = id => { const el = $('#' + id, ui); return el ? el.value : ''; };
    const dest = v('cma-where') || 'fa';
    cmWhere = dest;
    const o = { name: v('cma-name').trim(), pos: v('cma-pos'), age: +v('cma-age') || 24, ovr: +v('cma-ovr') || 70, pot: v('cma-pot') === '' ? null : +v('cma-pot'), dest };
    cmRead(ui, o);
    if (dest === 'draft' && (!o.pot || o.pot <= o.ovr)) o.pot = Math.min(99, o.ovr + 12);
    let p = null;
    try { p = Sim().cmCreate(state, o); } catch (e) { console.error(e); }
    if (!p) { toast('Could not make that player', 'bad'); return; }
    Snd.play('coin');
    const t = dest !== 'fa' && dest !== 'draft' ? teamById(dest) : null;
    toast(`${p.name} (${p.ovr} OVR) ${t ? 'joins the ' + t.name : dest === 'draft' ? 'enters the next draft' : 'is a free agent'}`, 'good');
    cmRefresh(true);
    openPlayerCard({ p, team: t });
  }
  // ---- the editor (from any player's card)
  function cmEditor(id) {
    const hit = simQ('cmFind', state, id); if (!hit) { toast('That player is gone', 'bad'); return; }
    const p = hit.p, T = (state.league.teams || []).slice().sort((a, b) => (a.city + a.name).localeCompare(b.city + b.name));
    const cur = hit.where === 'team' ? hit.t.id : hit.where;
    const opt = (v, lab) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(lab)}</option>`;
    const num = (id2, v, min, max) => `<input id="${id2}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${v == null ? '' : v}">`;
    modal({ title: 'EDIT PLAYER', cls: 'cm-edm', html: `<div class="cm-form ed">
        <label class="cm-f full"><small>NAME</small><input id="cme-name" maxlength="24" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(p.name)}"></label>
        <label class="cm-f"><small>POSITION</small><select id="cme-pos">${['PG', 'SG', 'SF', 'PF', 'C'].map(x => `<option ${x === p.pos ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="cm-f"><small>AGE</small>${num('cme-age', p.age, 17, 45)}</label>
        <label class="cm-f"><small>OVR</small>${num('cme-ovr', p.ovr, 40, 99)}</label>
        <label class="cm-f"><small>OVR POTENTIAL</small>${num('cme-pot', p.pot || '', 40, 99)}</label>
        <label class="cm-f full"><small>PLAYS FOR</small><select id="cme-where">${opt('fa', 'Free agency')}${opt('draft', 'Next draft class')}<optgroup label="Teams">${T.map(t => opt(t.id, t.city + ' ' + t.name)).join('')}</optgroup></select></label>
        ${p.ib ? `<p class="cm-note full">${sgn(p.ib)} of his OVR is Intangibles, earned in games. Potential is about his ratings alone.</p>` : ''}${cmDetails(p)}</div>`,
      buttons: [{ label: 'CANCEL', value: false, cls: 'teal' }, { label: 'RETIRE', value: 'retire', cls: 'danger' }, { label: 'SAVE', value: 'save', cls: 'gold' }] })
      .then(v => {
        if (v === 'retire') { cmRetireAsk(p); return; }
        if (v !== 'save') return;
        const box = $('.modal.cm-edm', app); if (!box) return;
        const val = s => { const el = $(s, box); return el ? el.value : null; };
        const ch = {}, nm = (val('#cme-name') || '').trim();
        if (nm && nm !== p.name) ch.name = nm;
        if (+val('#cme-age') && +val('#cme-age') !== p.age) ch.age = +val('#cme-age');
        if (val('#cme-pos') !== p.pos) ch.pos = val('#cme-pos');
        cmRead(box, ch);
        const o0 = p.ovr, ov = +val('#cme-ovr');
        if (val('#cme-ovr') !== '' && ov !== o0) ch.ovr = ov;
        const pv = val('#cme-pot');
        if (pv === '' && p.pot) ch.pot = null;
        if (pv !== '' && +pv !== (p.pot || null)) ch.pot = +pv;
        const where = val('#cme-where');
        let res = null;
        try {
          if (where && where !== cur) ch.dest = where;
          if (Object.keys(ch).length) Sim().cmEdit(state, id, ch);
          if (ch.dest) res = Sim().cmPlace(state, id, where, ch);
        } catch (e) { console.error(e); toast('Could not save that', 'bad'); return; }
        if (res && !res.ok) toast(res.why || 'Could not move him', 'bad');
        else { Snd.play('coin'); toast(res ? `${p.name} ${where === 'fa' ? 'is a free agent' : where === 'draft' ? 'enters the next draft' : 'joins the ' + (teamById(where) || {}).name}` : 'Saved', 'good'); }
        cmRefresh(true);
        const h2 = simQ('cmFind', state, id);
        if (h2) openPlayerCard({ p: h2.p, team: h2.t });
      });
  }
  function cmRetireAsk(p) {
    modal({ title: 'RETIRE ' + String(p.name).toUpperCase() + '?', cls: 'danger', body: 'He leaves the league for good. His stats and honors stay in the history.',
      buttons: [{ label: 'CANCEL', value: false, cls: 'teal' }, { label: 'RETIRE', value: true, cls: 'danger' }] })
      .then(ok => { if (!ok) return; if (simQ('cmRetire', state, p.id)) { toast(p.name + ' retires', ''); cmRefresh(true); } else toast('A team needs at least 8 players during the season', 'bad'); });
  }
  function cmNewAsk() {
    modal({ title: 'NEW LEAGUE?', cls: 'danger', body: 'This deletes this commissioner league and starts a fresh one from season 1. Your career is not touched.',
      buttons: [{ label: 'CANCEL', value: false, cls: 'teal' }, { label: 'NEW LEAGUE', value: true, cls: 'danger' }] })
      .then(ok => { if (!ok) return; let st = null; try { st = Sim().cmNew(); } catch (e) { st = null; } if (!st) { toast('Could not start a league', 'bad'); return; } state = st; setPlace('today'); renderCm(true); toast('A fresh league. Season 1 is yours.', 'good'); });
  }

  // ------------------------------------------------------------------ public + debug
  async function waitFor(fn, ms) { const t0 = Date.now(); while (!fn() && Date.now() - t0 < (ms || 15000)) await sleep(50); return !!fn(); }
  function ensureState() {
    if (state && state.player) return;
    draft = newDraft(); draft.name = 'Test Player'; draft.position = 'SG'; Object.assign(draft.look, { heightIn: 78, weightLb: 205, wingspanIn: 82 });
    state = sim('newCareer', { name: draft.name, number: 23, position: 'SG', look: draft.look }); save(); draft = null;
  }
  // v18: what the tutorial flashback (tutorial.js) borrows from the live game: the real HUD, dribble circle and SHOOT
  // button on a game it has staged, the cutscene dialogue box, and the sounds
  const TUT_API = {
    Snd, say: (segs, o) => dnLine(segs, o), who: dnWho, bigText, retrigger, esc, get ui() { return ui; }, get app() { return app; },
    tap() { if (DN.typing) { DN.typing(); return true; } if (DN.res) { DN.res(); return true; } return false; },   // v19: a tap on a flashback's dialogue box
    begin(cfg) {   // cfg: { s (session-like: my, opp, lu, lineups), hooks (g.tut), scene (arena options) }
      const D = DNA(); if (D) D.unmount();
      tutMus = true;
      scene('sleep', false); document.body.classList.remove('draftnight');
      const g = G = { s: cfg.s, tut: cfg.hooks, speed: 1, skip: false, ended: false, paused: false, feed: [] };
      setMode('game');
      scene('setCamMode', 'behind');
      scene('onCue', (type, c) => onCourtCue(G, type, c));
      scene('setScene', 'arena', cfg.scene);
      if (!canLive(cfg.s) || !startLive(g)) { G = null; return null; }
      return g;
    },
    end() {
      const g = G; if (g && g.tut) { g.ended = true; cancelAnimationFrame(g.raf); if (g.meter) closeLiveMeter(g); scene('stopMatch'); G = null; }
      scene('cine', null); scene('setCamMode', camMode()); scene('setMatchSpeed', 1);
      document.body.classList.remove('tut-cine', 'tut-on');
      tutMus = false;
    }
  };
  HR.UI = {
    boot, goHub, goTitle, goOffseason, startGame, toast, modal, tut: TUT_API,
    get state() { return state; }, reveal, openSub, pickSub, back: () => hubBack(), at: () => $('#hub-body', ui) ? hubAt() : null, lane: () => laneAt(), step: d => hubStep(d),
    door: () => { if (!$('#hub-body', ui)) return null; const a = hubAt(), L = laneAt(); return !a.includes(':') ? a : L.list[0] === a ? L.id : null; },   // which place you have just walked into (tour.js)
   
    debug: {
      state: () => state, session: () => G && G.s, fast(on) { dbgFast = on !== false; },
      async go(name, arg) {
        $$('.modal-bg', app).forEach(m => m.remove());
        if (window.HR.Tutorial && window.HR.Tutorial._abort) { try { window.HR.Tutorial._abort(); } catch (e) {} await sleep(30); }   // v18: a flashback left running by an earlier debug jump
        if (name === 'title') { state = null; goTitle(); return 'title'; }
        if (name === 'tutorial') {   // v18: straight into the flashback, from a white screen, with a made-up rookie
          const T_ = window.HR.Tutorial; if (!T_) return 'no tutorial';
          state = null; goTitle(); arg = arg || {};
          const w = dnWhite(); w.el.classList.add('go', 'full');
          const lk = Object.assign({ skin: 2, hair: 'afro', hairColor: '#1a1a1a', headband: null, shoes: '#f4f1ff', heightIn: 76, weightLb: 195, wingspanIn: 80 }, arg.look || {});
          const dctx = { origin: arg.origin || 'normal', name: arg.name || 'Rookie', pick: 7, team: myTeamFallback(), position: arg.position || 'SG', look: lk, year: 2027, white: w.el, school: arg.school || COLLEGES[0], number: 11, fast: false, debug: arg, result: null };
          music(ORIGIN_SONG[dctx.origin] || 'menu'); tutMus = true;   // v23
          T_.start(dctx).then(() => { tutMus = false; T_._lastResult = dctx.result; w.el.classList.add('fade'); setTimeout(() => w.el.remove(), 1500); goTitle(); });
          return 'tutorial';
        }
        if (name === 'endorse') {   // v31: debug.go('endorse', { brand: 'swish' | 'vest' | 'boxis' | <company id>, kind: 'shoe' | 'local' | 'sig', fans })
          ensureState(); arg = arg || {};
          if (arg.fans) state.player.fans = arg.fans;
          if (!$('#hub-body', ui)) goHub('today');
          En().force(state, arg.brand || 'swish', arg.kind); save();
          enPlay(() => refreshHub());
          return 'endorse';
        }
        if (name === 'street') { ensureState(); if (!$('#hub-body', ui)) goHub('today'); const ms = window.HR.Days.mates(state, 3); return startStreet({ pid: (arg && arg.pid) || (ms[0] && ms[0].id), to: (arg && arg.to) || 11, done: r => { window.HR._streetLast = r; } }) ? 'street' : 'no street'; }
        if (name === 'lab') { ensureState(); if (!$('#hub-body', ui)) goHub('today'); labPick(); return 'lab'; }
        if (name === 'practice') { ensureState(); if (!$('#hub-body', ui)) goHub('today'); const d_ = (arg && arg.id) || window.HR.Practice.today(state).picks[0].id; return startPractice({ id: d_, fixed: !!(arg && arg.fixed), dbg: 1 }) ? d_ : 'no practice'; }
        if (name === 'phone') { ensureState(); if (!$('#hub-body', ui)) goHub('today'); window.HR.Phone.open(); if (arg) window.HR.Phone.app(arg); return 'phone'; }
        if (name === 'biz') { ensureState(); if (!$('#hub-body', ui)) goHub('today'); openBiz(); return 'biz'; }
        if (name === 'arrival') {   // v33: debug.go('arrival', { tid, how: 'traded' | 'signed' | 'draft', from }): the welcome for any team, the save untouched
          const A_ = window.HR.Arrival; if (!A_) return 'no arrival';
          ensureState(); arg = arg || {}; if (!$('#hub-body', ui)) goHub('today');
          const v = A_.view(state, { tid: arg.tid || state.player.teamId, how: arg.how || 'signed', from: arg.from || null }); if (!v) return 'no team';
          arrBusy = true; const r = A_.run(v, { app, Snd, music }); r.promise.then(() => { arrBusy = false; music('menu'); });
          return 'arrival';
        }
        if (name === 'signing') {   // v28: the contract on its own, from a white screen: debug.go('signing', { pick, name, team })
          const S_ = window.HR.Signing; if (!S_) return 'no signing';
          state = null; goTitle(); arg = arg || {};
          const w = dnWhite(); w.el.classList.add('go', 'full');
          const tm = arg.team || myTeamFallback();
          S_.run({ white: w.el, app, Snd, team: tm, name: arg.name || 'Rookie', pick: arg.pick != null ? arg.pick : 7, year: arg.year || 2027, number: arg.number != null ? arg.number : 11, position: arg.position || 'SG', fast: !!arg.fast, logo: logoURL(tm) })
            .then(r => { S_._last = r; w.el.classList.add('fade'); setTimeout(() => w.el.remove(), 1500); goTitle(); });
          return 'signing';
        }
        if (name === 'create') {
          state = null; draft = null; goTitle();
          if (arg && typeof arg === 'object') {
            draft.name = arg.name != null ? arg.name : 'Shine'; draft.position = arg.position || draft.position;
            ['heightIn', 'weightLb', 'skin', 'hair', 'hairColor', 'headband', 'shoes'].forEach(k => { if (arg[k] !== undefined) draft.look[k] = arg[k]; });
            draft.look.wingspanIn = arg.wingspanIn != null ? arg.wingspanIn : (draft.look.heightIn || 78) + (arg.ape != null ? arg.ape : WS_DEF);
            if (arg.heightIn || arg.weightLb || arg.wingspanIn || arg.ape != null) draft.bodySet = true;
            if (arg.want) draft.want = Object.assign({}, arg.want);
            if (arg.step) draft.step = arg.step;
          }
          openCreate();
          if (arg && arg.auto) buildAct('fill');
          return 'create';
        }
        ensureState();
        if (name === 'hub') { goHub(arg || 'today'); return 'hub:' + (page ? tab + ':' + page : tab); }
        if (name === 'modal') { goHub('player:settings'); doReset(); return 'modal'; }
        if (name === 'pcard') {
          goHub('team:roster'); const rows = $$('.rc', ui); const b = arg === 'me' ? rows.find(r => r.classList.contains('me')) : (rows.find(r => $('.bdg.crown', r)) || rows[0]);
          if (b) b.click(); return 'pcard';
        }
        if (name === 'starcard') { goHub('league:stars'); const b = $('.prow', ui); if (b) b.click(); return 'starcard'; }
        if (name === 'teamm') { goHub('league:standings'); const b = $$('.tbl.stand tr[data-act]', ui)[arg || 0]; if (b) b.click(); return 'teamm'; }
        if (name === 'dyn') { if (DynShow() && DynShow().onAir()) { DynShow().stop(); await sleep(40); } dynBusy = false; dynPrep(); playDyn(arg === 'post' ? 'post' : 'pre', () => { if (ui && $('#hub-body', ui)) renderTab(true); }); await sleep(60); return 'dyn ' + (DynShow() && DynShow().onAir() ? 'on air' : 'no episode'); }
        if (name === 'offseason' || name === 'offers') { state.phase = 'offseason'; offCache = null; goOffseason(name === 'offers' ? 'offers' : 'summary'); return name; }
        state.player.energy = 100;
        if (name === 'game') { startGame(); return 'game'; }
        if (name === 'quarter') { startGame(); await sleep(1400); banner('QUARTER 2', 'End of Q1: 24-21'); await sleep(500); return 'quarter'; }
        if (name === 'ft' || name === 'ftmeter' || name === 'offense' || name === 'defense') {
          const want = name === 'offense' ? (ev => !isFT(ev) && ev.kind !== 'defense') : name === 'defense' ? (ev => ev.kind === 'defense') : isFT;
          dbgFast = true; startGame();
          // free throws are rare: ask the real session for one up front when it can (debug only)
          if ((name === 'ft' || name === 'ftmeter') && G && G.s && typeof G.s._ftMoment === 'function') {
            try { const s = G.s; s._ftMoment(2, 'Hacked on the arm going up! Two shots.', {}, (s.plan && s.plan[0] && s.plan[0][0]) || { end: 690, dur: 20 }); } catch (e) { console.warn(e); }
          }
          for (let i = 0; i < 200; i++) {
            const ok = await waitFor(() => !G || G.ended || (G.pick && G.cur), 8000);
            if (!ok || !G) break;
            if (G.ended) { state.player.energy = 100; if (!sim('nextGame', state)) break; G = null; startGame(); continue; }
            if (want(G.cur)) {
              dbgFast = false; const l = $('#lineups', ui); if (l) l.classList.add('out');
              if (name === 'ftmeter') { G.pick(0); await waitFor(() => $('#meter', ui), 3000); await sleep(+arg || 500); }
              return name;
            }
            const g = G, ti = g.cur.options.findIndex(o => !o.timing); g.pick(ti < 0 ? 0 : ti);
            await sleep(30); if (g.meterStop) g.meterStop({ preventDefault() {} });
            await waitFor(() => !g.cur, 4000);
          }
          dbgFast = false; return 'not found: ' + name;
        }
        if (['moment', 'meter', 'post', 'result'].includes(name)) {
          dbgFast = true; startGame();
          const ok = await waitFor(() => G && G.pick);
          if (name === 'post') { const g = G; g.pick = null; endGame(g, safeSimEnd(g)); dbgFast = false; await sleep(50); return 'post'; }
          dbgFast = false;
          if (name === 'moment') { const l = $('#lineups', ui); if (l) l.classList.add('out'); return ok ? 'moment' : 'no moment'; }
          const ti = Math.max(0, $$('.opt', ui).findIndex(b => $('.tm', b)));
          G.pick(ti);
          await waitFor(() => $('#meter', ui), 3000);
          if (name === 'meter') { await sleep(+arg || 400); return 'meter'; }
          await sleep(300); G.meterStop({ preventDefault() {} }); await waitFor(() => $('.bigtxt.result', app), 5000); await sleep(200); return 'result';
        }
        return 'unknown ' + name;
      },
    },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
