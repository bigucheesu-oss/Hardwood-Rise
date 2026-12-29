// Hardwood Rise — v35 HR.Money (Shine): dollars instead of coins, payday at the end of the season, the bank and the agency.
// One place for every rule about the player's own money, so the hub, the bank, the agency, the draft paperwork and free
// agency all read the same numbers:
//   - The balance is real dollars (st.player.cash). A new career starts at exactly $0.
//   - Salary is NOT paid when you sign. It builds up game by game (regular season, 82 games = one season's salary) and,
//     with every bonus, merch royalty and endorsement cheque, is held until the season ends. payday() pays it all at once.
//   - The contract itself (st.player.contract.amt, $K, kept by frontoffice.js) never changes because of an agent. What
//     changes is what you KNOW about it: know() turns the real number into what you remember (a range) or what your
//     agent tells you (a safe bet and a ceiling that is always true). A 10/10 Contracts agent knows it exactly.
//   - Agents (AGENTS) have Contracts and Negotiation out of 10 and an annual fee. Negotiation feeds the existing front
//     office (frontoffice.js worth() for you, and its counter): better offers, better counters, leverage from rival offers.
//   - Loans: the bank lends up to $100M in total (v35.2). Every term (fee, repayment, what happens if payday
//     falls short) is written out on the loan screen before you confirm; LOAN below is the single source of those terms.
// Plain script, no DOM. Also runs in Node via require().
if (typeof window !== 'undefined') { window.HR = window.HR || {}; }

(function () {
  'use strict';

  var REG = 82;                 // regular-season games a season (sim.js REG_GAMES): one season's salary is paid over these
  var COIN_USD = 25000;         // saves from before v35: one coin was about this much of a salary (1.4 coins a game per $1M a year)
  // contract incentives, paid with the salary at the end of the season (the old coin rewards, now in dollars)
  var BONUS = { win: 20000, grade: 40000, pog: 30000, playoff: 75000 };
  var AWARD = { MVP: 1000000, 'Rookie of the Year': 250000, 'Sixth Man of the Year': 250000, 'All-League': 500000, 'Scoring title': 250000, 'All-Star': 250000, Champions: 500000, 'Franchise Legend': 1000000 };
  // v39.5 (Shine): defaulting on the bank. Public image points lost: a missed payday, and again when even your things
  // can't cover it; a clean payday gives some back. max: the most it can take off at once
  var BANKHIT = { miss: 12, left: 15, heal: 6, max: 40 };
  var INSURE = 0.35;            // v39.4 (Shine): jewelry insurance, 35% of what each piece cost, every payday
  var HOMEFEE = 0.026;          // v40 (Shine): homes cost $26K a year per $1M of price (property tax and upkeep), every payday
  var MERCH = 100;              // merch royalties: $100 a game per square root of your fans (1M fans -> $100K a game)
  // the bank's terms (shown in full on the loan screen before you confirm)
  var LOAN = {
    fee: 0.08,                  // a one-time 8% fee, added to what you owe when you borrow
    late: 0.08,                 // whatever a payday can't cover grows 8% and waits for the next payday
    share: 0.5,                 // (unused since v35.2: the limit used to be half the pay left on your contract)
    max: 100000000,             // v35.2 (Shine): the bank lends up to $100M in total
    min: 100000                 // smallest loan
  };

  // ------------------------------------------------------------------ small helpers
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gaussOf(R) { var u = Math.max(1e-9, R()), v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * v); }
  function round50(k) { return Math.round(k / 50) * 50; }
  // $12,345,678
  function usd(n) { n = Math.round(+n || 0); return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US'); }
  // $0 · $850K · $1.25M · $14.5M · $120M
  function usdShort(n) {
    n = Math.round(+n || 0); var neg = n < 0, a = Math.abs(n), s;
    if (a < 1000) s = String(a);
    else if (a < 1e6) s = (a < 1e4 ? Math.round(a / 100) / 10 : Math.round(a / 1000)) + 'K';
    else { var m = a / 1e6; s = (m >= 100 ? Math.round(m) : m >= 10 ? Math.round(m * 10) / 10 : Math.round(m * 100) / 100) + 'M'; }
    return (neg ? '−$' : '$') + s;
  }
  // a whole-millions style label for ranges: $8M, $1.5M, $900K
  function usdRange(n) { return usdShort(n); }

  function Sim() { return (typeof window !== 'undefined' && window.HR && window.HR.Sim) || null; }
  function regGames(st) { var S = Sim(); return S && S.regGames ? S.regGames(st) : REG; }   // v74: this save's season
  function payShare(st) { var S = Sim(); return S && S.payShare ? S.payShare(st) : 1 / REG; }
  function pace(st) { var S = Sim(); return S && S.seasonPace ? S.seasonPace(st) : 1; }

  // ------------------------------------------------------------------ the player's money in the save
  // st.player.cash: dollars in your account. st.player.fin: everything else (held pay, debt, your agent, payday history).
  function ensure(st) {
    var p = st && st.player; if (!p) return null;
    var F = p.fin;
    if (!F || typeof F !== 'object') {
      F = p.fin = { v: 1, pend: null, debt: 0, borrowed: 0, agent: null, met: {}, paid: {}, log: [], last: null };
      if (typeof p.cash !== 'number') p.cash = Math.round((+p.coins || 0) * COIN_USD);   // a save from before v35: coins become dollars
      // a season already under way was paid in coins game by game: those games count as paid
      var t = myTeam(st), gp = st.phase === 'regular' && t ? (t.w || 0) + (t.l || 0) : st.phase === 'regular' ? 0 : regGames(st);
      F.pend = freshPend(st.season, Math.min(regGames(st), gp));
      if (st.phase === 'offseason') F.paid[st.season] = 1;   // last season was paid in coins already
    }
    if (Object.prototype.hasOwnProperty.call(p, 'coins')) delete p.coins;
    if (typeof p.cash !== 'number' || !isFinite(p.cash)) p.cash = 0;
    if (!F.pend) F.pend = freshPend(st.season, 0);
    if (!F.met) F.met = {};
    if (!F.paid) F.paid = {};
    if (!F.log) F.log = [];
    if (!Array.isArray(F.owned)) F.owned = [];   // v36: things bought in the city's stores
    return F;
  }
  function freshPend(s, g) { return { s: s, g: g || 0, sal: 0, bon: 0, merch: 0, end: 0, aw: [] }; }
  function myTeam(st) { try { var S = Sim(); if (S && S.myTeam) return S.myTeam(st); } catch (e) { /* ignore */ } var id = st.player && st.player.teamId; return st.league ? (st.league.teams || []).filter(function (t) { return t.id === id; })[0] : null; }
  function cash(st) { ensure(st); return st.player.cash; }
  // the salary of the contract you are on, in $K a season (front office contracts; the legacy coin contract as a fallback)
  function salaryK(st) { var c = st.player && st.player.contract; return c ? (+c.amt || +c.salary || 0) : 0; }

  // ------------------------------------------------------------------ earning (all held until payday)
  // every game your team plays (sat-out games too). o = { po, sat, win, grade, mvp, fans }. Returns what this game earned.
  function onGame(st, o) {
    var F = ensure(st); if (!F) return null;
    var P = F.pend, out = { sal: 0, bon: 0, merch: 0 };
    if (P.s !== st.season) { if (!F.paid[P.s] && P.s < st.season) payday(st); P = F.pend; if (P.s !== st.season) P = F.pend = freshPend(st.season, 0); }
    if (!o.po && P.g < regGames(st)) { out.sal = salaryK(st) * 1000 * payShare(st); P.sal += out.sal; P.g++; }
    if (!o.sat) {
      var b = (o.win ? BONUS.win : 0) + (o.grade === 'A+' || o.grade === 'A' ? BONUS.grade : 0) + (o.mvp ? BONUS.pog : 0) + (o.po ? BONUS.playoff : 0);
      var m = o.fans ? Math.round(Math.sqrt(Math.max(0, o.fans)) * MERCH) : 0;
      if (!o.po) { var k = pace(st); b = Math.round(b * k / 100) * 100; m = Math.round(m * k); }   // v74: a season's worth, spread over more games
      P.bon += b; P.merch += m; out.bon = b; out.merch = m;
    }
    return out;
  }
  // a season award, the title, the franchise-legend honour
  function award(st, name) {
    var F = ensure(st); if (!F) return 0;
    var a = AWARD[name] || 0; if (!a) return 0;
    F.pend.bon += a; F.pend.aw.push(name);
    return a;
  }
  // an endorsement payment (dollars): held with the rest of the season's pay
  function endorse(st, dollars) {
    var F = ensure(st); if (!F) return 0;
    var d = Math.max(0, Math.round(+dollars || 0)); F.pend.end += d; return d;
  }
  // what is waiting for you at the end of the season. The salary part is NOT itemised: you know you are owed a season's
  // salary, but the number would give away the contract.
  function held(st) {
    var F = ensure(st), P = F.pend;
    return { s: P.s, games: P.g, of: regGames(st), bon: Math.round(P.bon), merch: Math.round(P.merch), end: Math.round(P.end), extra: Math.round(P.bon + P.merch + P.end), aw: P.aw.slice() };
  }

  // ------------------------------------------------------------------ payday
  // The season is over: salary (any games the counter missed are paid at the current contract), bonuses, merch and
  // endorsements land in your account. Then the bank takes what you owe, and your agent's fee for next season comes out.
  function payday(st) {
    var F = ensure(st); if (!F) return null;
    var P = F.pend, s = P.s;
    if (F.paid[s]) return null;
    // only a season that is over: the one that just ended (offseason) or an older one nobody settled
    if (!(s < st.season || (s === st.season && st.phase === 'offseason'))) return null;
    try {   // the season's endorsement bonuses first (idempotent: endorse.js keeps its own flag per season)
      var EN = (typeof window !== 'undefined' && window.HR && window.HR.Endorse) || null;
      if (EN && EN.payBonuses && st.endorse) EN.payBonuses(st, s);
    } catch (e) { if (typeof console !== 'undefined') console.warn('endorse bonuses', e); }
    P = F.pend;
    var miss = Math.max(0, regGames(st) - P.g);
    if (miss) { P.sal += salaryK(st) * 1000 * payShare(st) * miss; P.g += miss; }
    var team = Math.round(P.sal + P.bon), merch = Math.round(P.merch), end = Math.round(P.end), gross = team + merch + end;
    var p = st.player;
    p.cash += gross;
    // v39.4 (Shine): jewelry insurance, 35% of each piece's price a year. What the account can't cover goes on the
    // bank's tab, and is collected below like the rest of what you owe
    var ins = 0, insOwed = 0, insN = 0;
    F.owned.forEach(function (o) { if (o.store === 'jewelry' && o.s <= s) { ins += Math.round((+o.price || 0) * INSURE); insN++; } });
    if (ins > 0) {
      var insPaid = Math.min(ins, Math.max(0, p.cash)); p.cash -= insPaid; insOwed = ins - insPaid;
      if (insOwed > 0) F.debt = Math.round((F.debt || 0) + insOwed);
    }
    // v40 (Shine): your homes' property tax and upkeep, the same way (what you can't pay, the bank pays and you owe)
    var hfee = 0, hfeeOwed = 0, hfeeN = 0;
    F.owned.forEach(function (o) { if (o.store === 'homes' && o.s <= s) { hfee += Math.round((+o.price || 0) * HOMEFEE); hfeeN++; } });
    if (hfee > 0) {
      var hPaid = Math.min(hfee, Math.max(0, p.cash)); p.cash -= hPaid; hfeeOwed = hfee - hPaid;
      if (hfeeOwed > 0) F.debt = Math.round((F.debt || 0) + hfeeOwed);
    }
    // the loan: the bank collects everything you owe from the account (the new pay and your savings)
    var loan = 0, late = 0, seized = [], seizedV = 0, back = 0, hit = 0, defaulted = false;
    if (F.debt > 0) {
      loan = Math.min(F.debt, Math.max(0, p.cash)); F.debt = Math.round(F.debt - loan); p.cash -= loan;
    }
    // v39.5 (Shine): a debt the account can't clear is a default. Your public image takes a hit, and the bank takes
    // what you bought in the city (valued at what you paid) to make up the rest. If that still isn't enough, what's
    // left stays as debt (growing 8%) and the image takes a second, bigger hit.
    if (F.debt > 0) {
      defaulted = true; hit += BANKHIT.miss;
      var pool = F.owned.slice();
      while (F.debt > 0 && pool.length) {
        // the cheapest thing that covers what's left, or else the most valuable thing you own
        pool.sort(function (a, b) { return (+a.price || 0) - (+b.price || 0); });
        var pickI = -1;
        for (var k = 0; k < pool.length; k++) if ((+pool[k].price || 0) >= F.debt) { pickI = k; break; }
        if (pickI < 0) pickI = pool.length - 1;
        var o = pool.splice(pickI, 1)[0], v = Math.round(+o.price || 0);
        F.owned.splice(F.owned.indexOf(o), 1);
        seized.push({ id: o.id, store: o.store, name: o.name, price: v }); seizedV += v;
        var J = p.look && p.look.jewel; if (J) Object.keys(J).forEach(function (sl) { if (J[sl] === o.id) delete J[sl]; });
        if (J && !Object.keys(J).length) delete p.look.jewel;
        if (v >= F.debt) { back = v - F.debt; p.cash += back; F.debt = 0; } else F.debt = Math.round(F.debt - v);
      }
      if (F.debt > 0) { hit += BANKHIT.left; late = Math.round(F.debt * LOAN.late); F.debt += late; }
    }
    F.hit = Math.max(0, Math.min(BANKHIT.max, (F.hit || 0) + hit - (defaulted ? 0 : BANKHIT.heal)));   // a clean payday heals a little
    // the agent: next season's fee, or the agent walks
    var fee = 0, left = null, A = agentOf(st);
    if (A && F.agent && (F.agent.thru || 0) <= s) {
      if (p.cash >= A.fee) { fee = A.fee; p.cash -= fee; F.agent.thru = s + 1; }
      else { left = { id: A.id, name: A.name, fee: A.fee }; F.agent = null; }
    }
    F.paid[s] = 1;
    F.last = { s: s, team: team, merch: merch, end: end, gross: gross, loan: loan, late: late, debt: F.debt, fee: fee, ins: ins, insN: insN, insOwed: insOwed, hfee: hfee, hfeeN: hfeeN, hfeeOwed: hfeeOwed, seized: seized, seizedV: seizedV, back: back, hit: hit, imgHit: F.hit, defaulted: defaulted, agent: A && !left ? A.name : null, left: left, cash: p.cash, aw: P.aw.slice(), seen: 0 };
    logF(F, { s: s, k: 'pay', amt: gross });
    if (loan) logF(F, { s: s, k: 'loanpay', amt: loan });
    if (fee) logF(F, { s: s, k: 'fee', amt: fee, who: A.name });
    if (ins) logF(F, { s: s, k: 'insure', amt: ins, n: insN });
    if (hfee) logF(F, { s: s, k: 'homefee', amt: hfee, n: hfeeN });
    if (seized.length) logF(F, { s: s, k: 'seized', amt: seizedV, n: seized.length });
    F.pend = freshPend(s + 1, 0);
    return F.last;
  }
  // v39.5: how much the bank has knocked off your public image (endorse.js profile subtracts it)
  function imageHit(st) { var F = ensure(st); return F ? Math.max(0, +F.hit || 0) : 0; }
  // what the jewelry you own costs to insure each year
  // v40: what the homes you own cost each year (property tax and upkeep)
  function homeFees(st) { var F = ensure(st); if (!F) return 0; return F.owned.reduce(function (a, o) { return a + (o.store === 'homes' ? Math.round((+o.price || 0) * HOMEFEE) : 0); }, 0); }
  function insurance(st) { var F = ensure(st); if (!F) return 0; return F.owned.reduce(function (a, o) { return a + (o.store === 'jewelry' ? Math.round((+o.price || 0) * INSURE) : 0); }, 0); }
  function logF(F, e) { F.log.unshift(e); if (F.log.length > 40) F.log.length = 40; }
  // the payday summary, once (ui.js shows it on the season summary)
  function lastPayday(st) { var F = ensure(st); return F && F.last ? F.last : null; }
  function seePayday(st) { var F = ensure(st); if (F && F.last) F.last.seen = 1; }

  // ------------------------------------------------------------------ the bank
  // what is left on your contract, in dollars (this season counts until it is over)
  function contractLeft(st) {
    var c = st.player.contract; if (!c) return 0;
    var amt = salaryK(st) * 1000;
    if (c.end == null) return amt * Math.max(0, c.years || 0);
    var first = st.phase === 'offseason' ? st.season + 1 : st.season;
    return amt * Math.max(0, c.end - first + 1);
  }
  function loanLimit(st) {
    var F = ensure(st);
    var cap = LOAN.max;   // v35.2 (Shine): a flat limit, up to $100M owed at once, whatever your contract
    return Math.max(0, cap - Math.round(F.debt || 0));
  }
  function loanView(st) {
    var F = ensure(st), lim = loanLimit(st);
    return { cash: st.player.cash, debt: Math.round(F.debt || 0), borrowed: F.borrowed || 0, limit: lim, min: LOAN.min, fee: LOAN.fee, late: LOAN.late, share: LOAN.share,
      can: lim >= LOAN.min, heldExtra: held(st).extra };
  }
  // what a loan of `amt` dollars costs (shown before you confirm)
  function loanQuote(st, amt) {
    amt = Math.round(+amt || 0);
    var fee = Math.round(amt * LOAN.fee);
    return { amt: amt, fee: fee, owe: amt + fee, totalDebt: Math.round((ensure(st).debt || 0) + amt + fee), limit: loanLimit(st) };
  }
  function borrow(st, amt) {
    var F = ensure(st); amt = Math.round(+amt || 0);
    var lim = loanLimit(st);
    if (amt < LOAN.min) return { ok: false, why: 'The smallest loan is ' + usd(LOAN.min) + '.' };
    if (amt > lim) return { ok: false, why: lim < LOAN.min ? 'The bank won\'t lend you any more right now.' : 'The most the bank will lend you is ' + usd(lim) + '.' };
    var q = loanQuote(st, amt);
    st.player.cash += amt; F.debt = Math.round((F.debt || 0) + q.owe); F.borrowed = (F.borrowed || 0) + amt;
    logF(F, { s: st.season, k: 'loan', amt: amt, fee: q.fee });
    return { ok: true, amt: amt, fee: q.fee, owe: q.owe, debt: F.debt, cash: st.player.cash };
  }
  function repay(st, amt) {
    var F = ensure(st); amt = Math.round(+amt || 0);
    var most = Math.min(st.player.cash, Math.round(F.debt || 0));
    if (most <= 0) return { ok: false, why: F.debt > 0 ? 'You don\'t have any cash to pay it with.' : 'You don\'t owe the bank anything.' };
    amt = clamp(amt || most, 1, most);
    st.player.cash -= amt; F.debt = Math.round(F.debt - amt);
    logF(F, { s: st.season, k: 'repay', amt: amt });
    return { ok: true, amt: amt, debt: F.debt, cash: st.player.cash };
  }

  // ------------------------------------------------------------------ the agency
  // Contracts (c): how well the agent reads your contracts. Negotiation (n): how well they get you paid.
  // Fee: $500K for a 3/2 agent up to $10M for a 10/10 one, growing exponentially with quality (negotiation weighs a bit
  // more, since it is the half that earns you money). Rounded to $50K.
  var AGENTS = [
    { id: 'bell', name: 'Marcus Bell', nick: 'The Closer', c: 10, n: 10, desc: 'Has never lost a negotiation he cared about. Knows your contract better than the team that wrote it.',
      look: { heightIn: 74, weightLb: 205, skin: 4, hair: 'buzz', hairColor: '#1a1a1a', beard: true }, suit: '#1b1d2e', face: 'smirk' },
    { id: 'okoro', name: 'Nadia Okoro', c: 9, n: 8, desc: 'Ex-league counsel turned agent. Quiet, precise, and quietly terrifying across the table.',
      look: { heightIn: 68, weightLb: 140, skin: 5, hair: 'puffs', hairColor: '#1a1a1a', beard: false }, suit: '#3a2450', face: 'flat' },
    { id: 'solberg', name: 'Ingrid Solberg', c: 10, n: 4, desc: 'A former league auditor. Reads a contract like a bedtime story. Hates arguing about money.',
      look: { heightIn: 70, weightLb: 140, skin: 0, hair: 'long', hairColor: '#e8d8a0', beard: false }, suit: '#5a6a7a', face: 'flat' },
    { id: 'tanaka', name: 'Yuki Tanaka', c: 7, n: 9, desc: 'Plays GMs against each other for sport. Gets the bag, then guesses at the fine print.',
      look: { heightIn: 69, weightLb: 150, skin: 1, hair: 'flat', hairColor: '#1a1a1a', beard: false }, suit: '#14364a', face: 'smirk' },
    { id: 'whitfield', name: 'Dana Whitfield', c: 8, n: 8, desc: 'Twenty years in the business and still answers on the first ring. Solid at everything.',
      look: { heightIn: 70, weightLb: 160, skin: 2, hair: 'long', hairColor: '#3a2416', beard: false }, suit: '#2a3a2a', face: 'smile' },
    { id: 'valdez', name: 'Rico Valdez', c: 5, n: 9, desc: 'A shark in a linen suit. Will get you paid. Can\'t tell you exactly how much.',
      look: { heightIn: 72, weightLb: 190, skin: 2, hair: 'flat', hairColor: '#1a1a1a', beard: true }, suit: '#d8cdb0', face: 'smirk' },
    { id: 'raman', name: 'Priya Raman', c: 9, n: 3, desc: 'A former team accountant. Knows every clause by heart, but folds the moment a GM raises his voice.',
      look: { heightIn: 65, weightLb: 125, skin: 3, hair: 'long', hairColor: '#1a1a1a', beard: false }, suit: '#6a2a3a', face: 'smile' },
    { id: 'mendez', name: 'Gloria Mendez', c: 6, n: 7, desc: 'Built her client list one rookie at a time. Fair, loud and loyal.',
      look: { heightIn: 66, weightLb: 150, skin: 2, hair: 'puffs', hairColor: '#4a2a1a', beard: false }, suit: '#8a3a1a', face: 'smile' },
    { id: 'park', name: 'Theo Park', c: 7, n: 5, desc: 'Young, organised, spreadsheets for everything. Still learning how to make a GM sweat.',
      look: { heightIn: 71, weightLb: 165, skin: 1, hair: 'flat', hairColor: '#2a1a10', beard: false }, suit: '#2a3a6a', face: 'smile' },
    { id: 'kaplan', name: 'Benny Kaplan', nick: 'Two Phones', c: 3, n: 7, desc: 'Always on two calls. Gets you a better number and then loses the paperwork.',
      look: { heightIn: 67, weightLb: 210, skin: 0, hair: 'bald', hairColor: '#6a5a4a', beard: true }, suit: '#4a4a52', face: 'smirk' },
    { id: 'pratt', name: 'Howard Pratt', c: 5, n: 4, desc: 'A semi-retired family lawyer who took up sports. Reliable, careful, a little slow.',
      look: { heightIn: 70, weightLb: 200, skin: 0, hair: 'buzz', hairColor: '#c9ccd6', beard: false }, suit: '#5a4630', face: 'flat' },
    { id: 'brennan', name: 'Walt Brennan', c: 4, n: 6, desc: 'An old-school talker with a handshake for everyone. Reads contracts with his glasses on his forehead.',
      look: { heightIn: 73, weightLb: 230, skin: 1, hair: 'buzz', hairColor: '#8a7a6a', beard: true }, suit: '#3a2a2a', face: 'smile' },
    { id: 'moretti', name: 'Sal Moretti', c: 2, n: 5, desc: 'Says "trust me" a lot. Some GMs do. He has no idea what is in your contract.',
      look: { heightIn: 69, weightLb: 185, skin: 1, hair: 'flat', hairColor: '#1a1a1a', beard: false }, suit: '#1a1a1a', face: 'smirk' },
    { id: 'dre', name: 'Cousin Dre', c: 3, n: 2, desc: 'Your cousin\'s friend. Has a business card. It\'s handwritten. He means well.',
      look: { heightIn: 71, weightLb: 175, skin: 4, hair: 'braids', hairColor: '#1a1a1a', beard: false }, suit: '#2a5a8a', face: 'smile', casual: 1 }
  ];
  function feeOf(a) {
    var q = clamp((0.45 * a.c + 0.55 * a.n) / 10, 0.15, 1);
    return Math.max(250000, Math.round(500000 * Math.pow(20, (q - 0.245) / 0.755) / 50000) * 50000);
  }
  AGENTS.forEach(function (a) { a.fee = feeOf(a); });
  AGENTS.sort(function (a, b) { return b.fee - a.fee; });
  var BY_ID = {}; AGENTS.forEach(function (a) { BY_ID[a.id] = a; });
  function agentOf(st) { var F = ensure(st); return F && F.agent ? BY_ID[F.agent.id] || null : null; }
  function agentInfo(st) { var F = ensure(st), A = agentOf(st); return A ? { agent: A, since: F.agent.since, thru: F.agent.thru } : null; }
  // v36: the city's stores. item = { id, name, price, cat }. Cash only (borrow at the bank for the big ones).
  function owned(st, store) { var F = ensure(st); return store ? F.owned.filter(function (o) { return o.store === store; }) : F.owned; }
  function owns(st, store, id) { return owned(st, store).some(function (o) { return o.id === id; }); }
  function purchase(st, store, item) {
    var F = ensure(st), p = st.player, price = Math.round(+item.price || 0);
    if (!item || !item.id || price < 0) return { ok: false, why: 'That isn\'t for sale.' };
    if (item.once !== false && owns(st, store, item.id)) return { ok: false, why: 'You already own that.' };
    if (p.cash < price) return { ok: false, why: 'You need ' + usd(price - p.cash) + ' more.', short: price - p.cash };
    p.cash -= price;
    var o = { id: item.id, store: store, name: item.name || item.id, price: price, cat: item.cat || null, s: st.season };
    if (item.data) o.data = JSON.parse(JSON.stringify(item.data));   // v37: what it looks like (a shoe's colorway)
    F.owned.push(o);
    logF(F, { k: 'buy', s: st.season, store: store, id: item.id, amt: price });
    return { ok: true, item: o, cash: p.cash };
  }
  // hire: the first year's fee now (in the offseason it covers next season); it renews every payday
  function hire(st, id) {
    var F = ensure(st), A = BY_ID[id];
    if (!A) return { ok: false, why: 'No such agent.' };
    var cur = agentOf(st);
    if (cur && cur.id === id) return { ok: false, why: A.name + ' already represents you.' };
    if (st.player.cash < A.fee) return { ok: false, why: 'You need ' + usd(A.fee - st.player.cash) + ' more to hire ' + A.name + '.', short: A.fee - st.player.cash };
    st.player.cash -= A.fee;
    F.agent = { id: A.id, since: st.season, thru: st.phase === 'offseason' ? st.season + 1 : st.season };
    logF(F, { s: st.season, k: 'hire', amt: A.fee, who: A.name });
    return { ok: true, agent: A, cash: st.player.cash, replaced: cur ? cur.name : null };
  }
  function fire(st) {
    var F = ensure(st), A = agentOf(st); if (!A) return { ok: false, why: 'You don\'t have an agent.' };
    F.agent = null; logF(F, { s: st.season, k: 'fire', who: A.name });
    return { ok: true, agent: A };
  }

  // ------------------------------------------------------------------ what you know about a contract
  // The real number goes in; what you know comes out. Seeded by the contract and the agent, so the same contract read by
  // the same agent always shows the same thing, and a different agent reads it differently.
  //   no agent       -> a rounded range around the real salary ("$8M–$15M"): "You don't really remember."
  //   Contracts 1-9  -> the agent's safe bet (always under the real number, by an amount that varies from contract to
  //                     contract) and a ceiling that is always true (rounded up past the real number)
  //   Contracts 10   -> the exact number
  // amtK: the real salary in $K a season. key: which contract (ctKey / offerKey). who: the player's name.
  function ctKey(c) { return c ? ['ct', c.team || '', c.start != null ? c.start : '', c.end != null ? c.end : c.years || '', c.signed != null ? c.signed : ''].join(':') : 'ct'; }
  function offerKey(st, o) { return ['of', o.tid || o.teamId || '', st ? st.season : '', o.yrs || o.years || ''].join(':'); }
  function readContract(amtK, key, who, A) {
    var amt = Math.round((+amtK || 0) * 1000);
    if (!amt) return { exact: true, amt: 0, text: usd(0) };
    // seeded by the deal (not the dollar amount): when an offer goes up after a counter, what you see goes up with it
    var R = rng(hash([who || '', key || '', A ? A.id : '-'].join('|')));
    if (A && A.c >= 10) return { exact: true, agent: A.id, amt: amt, text: usd(amt) };
    if (A) {
      // the safe bet: the agent shaves something off to be sure. How much depends on the rating AND on this contract
      var room = 0.03 + (10 - A.c) * 0.032;                       // 9: ~6%, 7: ~13%, 5: ~19%, 2: ~29%
      var shave = room * (0.1 + 0.9 * Math.pow(R(), 0.8));        // anywhere from close to spot-on up to the full room
      if (R() < 0.18) shave *= 0.35 + R() * 0.4;                  // now and then a lucky read
      var est = Math.floor(amt * (1 - shave)) - Math.floor(R() * 997);
      est = Math.max(Math.floor(amt * 0.5), Math.min(est, amt - 1 - Math.floor(R() * 4000)));
      // the ceiling: a true upper bound, rounded up to a clean number
      var over = (0.04 + (10 - A.c) * 0.04) * (0.25 + 0.75 * R());
      var step = amt >= 1e7 ? 500000 : amt >= 2e6 ? 100000 : 50000;
      var ceil = Math.ceil(amt * (1 + over) / step) * step; if (ceil <= amt) ceil += step;
      return { exact: false, agent: A.id, est: est, ceil: ceil, text: usd(est), sub: 'AGENT\'S SAFE BET', cap: 'DEFINITELY CAN\'T GO OVER ' + usd(ceil) };
    }
    var dn = 0.14 + R() * 0.2, up = 0.16 + R() * 0.26;
    var st2 = amt >= 5e6 ? 1e6 : amt >= 2e6 ? 5e5 : 1e5;
    var lo = Math.floor(amt * (1 - dn) / st2) * st2, hi = Math.ceil(amt * (1 + up) / st2) * st2;
    if (lo >= amt) lo -= st2; if (hi <= amt) hi += st2;
    lo = Math.max(st2, lo);
    return { exact: false, lo: lo, hi: hi, text: usdRange(lo) + '–' + usdRange(hi), sub: 'You don\'t really remember.' };
  }
  // your current contract, as you know it right now
  function knowMine(st) {
    var c = st.player && st.player.contract; if (!c) return null;
    var k = readContract(salaryK(st), ctKey(c), st.player.name, agentOf(st));
    k.yrs = c.end != null ? Math.max(0, c.end - st.season + (st.phase === 'offseason' ? 0 : 1)) : (c.years || 0);
    k.total = c.end != null && c.start != null ? c.end - c.start + 1 : null;
    return k;
  }
  // any amount that is about YOUR money (an offer, an extension): read by your agent, or a range
  function know(st, amtK, key) { return readContract(amtK, key, st.player.name, agentOf(st)); }
  // the same reading as a short one-line label: "$8M–$15M", "~$9.49M (≤ $13.5M)", "$11,000,000"
  function short(k) {
    if (!k) return '';
    if (k.exact) return usdShort(k.amt);
    if (k.lo != null) return usdRange(k.lo) + '–' + usdRange(k.hi);
    return '~' + usdShort(k.est) + ' · ≤ ' + usdShort(k.ceil);
  }
  // a total over several seasons, read the same way
  function times(k, n) {
    if (!k) return k; n = Math.max(1, n || 1);
    if (k.exact) return { exact: true, amt: k.amt * n, text: usd(k.amt * n) };
    if (k.lo != null) return { exact: false, lo: k.lo * n, hi: k.hi * n, text: usdRange(k.lo * n) + '–' + usdRange(k.hi * n) };
    return { exact: false, est: k.est * n, ceil: k.ceil * n, text: usd(k.est * n) };
  }

  // ------------------------------------------------------------------ negotiation (frontoffice.js asks these)
  // what your agent's Negotiation does to what GMs are willing to pay you (worth(): W = the number they want to pay,
  // M = the most they would go to). No agent: nothing. A 2/10 agent: about +1% / +1.6%. A 10/10 agent: +5% / +8%.
  function negBoost(st) {
    var A = agentOf(st); if (!A) return { w: 1, m: 1, n: 0 };
    return { w: 1 + 0.05 * A.n / 10, m: 1 + 0.08 * A.n / 10, n: A.n };
  }
  // leverage: a good agent uses the best rival offer to pull a GM's limit up toward it
  function leverage(st, M, rivalK) {
    var A = agentOf(st); if (!A || !rivalK || rivalK <= M) return M;
    var pull = rivalK * (1 + 0.004 * A.n), most = M * (1 + 0.013 * A.n);
    return Math.max(M, Math.min(pull, most));
  }
  // the number your agent asks for in a counter: they estimate how far this GM will go (M) and ask just under it.
  // A good negotiator reads M closely; a weak one misreads it (asks too little and leaves money, or too much and annoys
  // the GM). Returns null when the agent thinks the offer is already as high as it goes.
  function agentAsk(st, o) {
    var A = agentOf(st); if (!A) return null;
    var R = rng(hash(['ask', st.player.name, o.tid, st.season, o.n || 0, o.amt, A.id].join('|')));
    var err = gaussOf(R) * (0.015 + (10 - A.n) * 0.021);
    var read = o.M * (1 + err);
    var ask = round50(Math.min(o.max || Infinity, read * (0.968 + R() * 0.012)));
    if (ask <= o.amt * 1.01) return null;
    return ask;
  }
  // your agent's take on an offer: STRONG / FAIR / LOWBALL, read against your market value with their skill as noise
  function take(st, amtK, marketK, key) {
    var A = agentOf(st); if (!A || !marketK) return null;
    var R = rng(hash(['take', st.player.name, key, amtK, A.id].join('|')));
    var ratio = amtK / marketK * (1 + gaussOf(R) * (0.015 + (10 - A.n) * 0.018));
    return ratio >= 1.06 ? { k: 'strong', label: 'STRONG', line: A.name.split(' ')[0] + ': "That\'s a strong number. I\'d take it."' }
      : ratio >= 0.93 ? { k: 'fair', label: 'FAIR', line: A.name.split(' ')[0] + ': "Fair. There might be a little more in it."' }
      : { k: 'low', label: 'LOWBALL', line: A.name.split(' ')[0] + ': "That\'s a lowball. Don\'t sign it yet."' };
  }

  // ------------------------------------------------------------------ first visits (dialogue picks in city.js)
  function met(st, place) { var F = ensure(st); return !!(F.met && F.met[place]); }
  function meet(st, place) { var F = ensure(st); F.met[place] = st.season; }

  var Money = {
    owned: owned, owns: owns, purchase: purchase,
    REG: REG, COIN_USD: COIN_USD, INSURE: INSURE, insurance: insurance, HOMEFEE: HOMEFEE, homeFees: homeFees, BANKHIT: BANKHIT, imageHit: imageHit, BONUS: BONUS, AWARD: AWARD, LOAN: LOAN, AGENTS: AGENTS, AGENT: BY_ID,
    ensure: ensure, cash: cash, salaryK: salaryK, onGame: onGame, award: award, endorse: endorse, held: held,
    payday: payday, lastPayday: lastPayday, seePayday: seePayday,
    contractLeft: contractLeft, loanLimit: loanLimit, loanView: loanView, loanQuote: loanQuote, borrow: borrow, repay: repay,
    agentOf: agentOf, agentInfo: agentInfo, hire: hire, fire: fire, feeOf: feeOf,
    ctKey: ctKey, offerKey: offerKey, readContract: readContract, knowMine: knowMine, know: know, short: short, times: times,
    negBoost: negBoost, leverage: leverage, agentAsk: agentAsk, take: take,
    met: met, meet: meet, usd: usd, usdShort: usdShort
  };
  if (typeof window !== 'undefined') window.HR.Money = Money;
  if (typeof module !== 'undefined' && module.exports) module.exports = Money;
})();
