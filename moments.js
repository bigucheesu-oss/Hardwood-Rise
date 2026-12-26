// Hardwood Rivals — HR.Moments (v85, Shine): PLAY BY MOMENTS.
// "If they pick moments, when they play a game it shows them a basketball version of the reference photo as the game sims and drops them into moments and
// asks them if they want to play, like, your team has a shot to take the lead, hop in? You're guarding for the last 5 seconds
// of the shot clock, hop in? 2 minutes left of a close game, hop in? Buzzer beater chance, hop in?"
//
// The game that sims is the real one: the same HR.Match engine, ten players and a running clock, with the computer playing
// you. So a moment is not a separate mini game. It is the exact second the sim was stopped at, handed over (Match.takeOver)
// and handed back when the play is done (Match.handBack), and everything ends up in one box score.
//   Director  watches the engine and decides which seconds are worth asking about. No DOM: tests run it in Node.
//   Reader    turns the engine's events into plays ("24 FOOT THREE"), one at a time.
//   View      the screen while the game sims: the arena, the giant board, the marks on the floor, the broadcast bar, the ask.
// Every rule here reads the game in front of it (score, clocks, who has the ball, ratings, runs). No names, no teams.
(function () {
  'use strict';
  var HR = typeof window !== 'undefined' ? (window.HR = window.HR || {}) : {};
  var HX = 12.725;   // v117 (match.js)
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mmss(t) { t = Math.max(0, t); var c = Math.ceil(t); return Math.floor(c / 60) + ':' + ('0' + c % 60).slice(-2); }
  function secs(t) { t = Math.max(1, Math.ceil(t)); return t + (t === 1 ? ' second' : ' seconds'); }
  function qName(q) { return q > 5 ? 'OT' + (q - 4) : q > 4 ? 'OT' : 'Q' + q; }
  function standing(mar) { return mar === 0 ? 'Tied' : mar > 0 ? 'Up ' + mar : 'Down ' + -mar; }

  // ------------------------------------------------------------------ the director
  // big moments are always asked. The rest take turns: at least `gap` game seconds since the last ask (times the kind's
  // `need`: the better the moment, the sooner it may come), never the same kind twice running, CAP of them a game.
  var CLOSE = 8, CLUTCH = 120, LAST = 26, CAP = 8, SLICES = 11;
  var KIND = {
    clutch: { big: 1 }, overtime: { big: 1 }, winner: { big: 1 }, stop: { big: 1 }, buzzer: { big: 1 }, line: { big: 1 }, self: { big: 1 },
    lead: { need: 0.7 }, clockD: { need: 0.45 }, clockO: { need: 0.55 }, runThem: { need: 0.7 }, runUs: { need: 0.9 },
    hot: { need: 0.8 }, star: { need: 0.9 }, mile: { need: 0.6 }, fast: { need: 1.1 }, mismatch: { need: 1.2 }, play: { need: 1.45 }
  };
  function Director(M) {
    this.M = M; this.log = []; this.n = 0; this.lastT = 0; this.kinds = []; this.asked = {}; this.miles = {};
    this.run = { team: -1, pts: 0 }; this.streak = {}; this.P = { n: -1 }; this.cur = null;
    this.gap = Math.max(50, 4 * M.qlen / SLICES);
  }
  var DP = Director.prototype;
  DP.elapsed = function () {
    var M = this.M, q = M.quarter, ot = Math.max(60, Math.round(M.qlen * 5 / 12));
    return q <= 4 ? (q - 1) * M.qlen + (M.qlen - M.clock) : 4 * M.qlen + (q - 5) * ot + (ot - M.clock);
  };
  // what happened, simmed or played: runs, and who is hot (makes in a row)
  DP.event = function (t, o) {
    var S = this.streak, r = this.run;
    if (t === 'score') {
      if (r.team === o.team) r.pts += o.pts; else { r.team = o.team; r.pts = o.pts; }
      if (o.kind !== 'ft') { var k = o.team + '|' + o.who; S[k] = (S[k] || 0) + 1; this.shooter = null; }
    } else if (t === 'release') this.shooter = o.team + '|' + o.who;
    else if (t === 'miss' && this.shooter) { S[this.shooter] = 0; this.shooter = null; }
  };
  DP.hot = function (p) { return this.streak[p.team + '|' + p.name] || 0; };
  DP._ready = function (kind) {
    var K = KIND[kind]; if (K.big) return true;
    if (this.n >= CAP) return false;
    var since = this.elapsed() - this.lastT; if (since < this.gap * K.need) return false;
    var L = this.kinds; return L[L.length - 1] !== kind && (L[L.length - 2] !== kind || since > this.gap * 1.6);
  };
  DP._make = function (kind, tag, text, until) {
    var M = this.M, mar = M.score[0] - M.score[1], el = this.elapsed();
    if (!KIND[kind].big) this.n++;
    this.kinds.push(kind); this.lastT = el;
    return { kind: kind, big: !!KIND[kind].big, tag: tag, text: text, until: until || 'poss', off: !!(M.off && M.off.team === 0), q: M.quarter, clock: M.clock, shot: M.shotOn && M.clock > M.shot ? M.shot : null, mar: mar, el: el };
  };
  // call after every engine step while the game sims. A moment, or null
  DP.tick = function () {
    var D = this, M = D.M, me = M.me, off = M.off, b = M.ball, H = b.holder;
    if (!me || !off || M.done || !M.autoMe) return null;
    var q = M.quarter, clk = M.clock, mar = M.score[0] - M.score[1], am = Math.abs(mar), late = q >= 4, A = D.asked;
    if (M.phase === 'ft') {   // you, at the line, with the game on it
      var F = M.ftS;
      if (F && F.by === me && H === me && !me.act && F.k === 0 && D.ftS !== F) {
        D.ftS = F;
        if (late && clk <= CLUTCH && am <= 4) return D._make('line', 'AT THE LINE', 'You\'re at the line for ' + (F.n > 1 ? F.n : 'one') + '. ' + standing(mar) + ', ' + mmss(clk) + ' left.', 'ft');
      }
      return null;
    }
    if (M.phase !== 'live' || M._pendingInbound || M.endAfterShot || b.st !== 'held' || !H || H.team !== off.team) return null;
    if (me.stun > 0 || me.oob || (H.act && H.act.type !== 'sizeup') || (me.act && me.act.type !== 'sizeup') || H.drive || H.postUp) return null;
    var P = D.P; if (P.n !== M.possN) P = D.P = { n: M.possN };
    if (H.hold < 0.25) return null;
    if (D.want && (off.stage !== 'advance' || H === me || clk < 30)) { D.want = false; return D._make('self', 'YOUR CALL', off.team === me.team ? 'Your team has the ball.' : 'You\'re on defense.'); }   // you tapped HOP IN yourself
    var ours = off.team === me.team, set = off.stage === 'set' || off.stage === 'action', sh = M.shotOn ? M.shot : 24, d = M._defOf(me), man = M._manOf(me);

    // ---- the ones that are always asked
    if (q > 4 && !A['ot' + q]) {
      A['ot' + q] = 1; A['cl' + q] = 1;
      return D._make('overtime', q > 5 ? 'OVERTIME ' + (q - 4) : 'OVERTIME', 'It\'s going to overtime. ' + (ours ? 'Your ball first.' : 'They have it first.'), 'period');
    }
    if (late && clk <= CLUTCH && clk > LAST && am <= CLOSE && !A['cl' + q]) {
      A['cl' + q] = 1;
      return D._make('clutch', '2 MINUTES LEFT', (clk > 105 ? '2 minutes' : mmss(clk)) + ' left in a close game. ' + standing(mar) + '. Close it out.', 'period');
    }
    if (late && clk <= LAST && clk >= 3.5 && (set || clk < 12)) {
      if (ours && mar <= 0 && mar >= -3 && !A['w' + P.n]) {
        A['w' + P.n] = 1; A['b' + q] = 1;
        return D._make('winner', 'LAST SHOT', standing(mar) + ' with ' + secs(clk) + ' left. ' + (mar === -3 ? 'A three ties it.' : 'Your team has the ball for the win.'), 'period');
      }
      if (!ours && mar >= 0 && mar <= 3 && !A['s' + P.n]) {
        A['s' + P.n] = 1;
        return D._make('stop', 'ONE STOP', standing(mar) + ' with ' + secs(clk) + ' left. ' + (mar ? 'One stop wins it.' : 'Get the stop.'), 'period');
      }
    }
    if (ours && !late && clk <= 8 && clk >= 3.5 && !A['b' + q]) {
      A['b' + q] = 1;
      if (q === 2 || M.R() < 0.55) return D._make('buzzer', 'BUZZER BEATER', secs(clk) + ' left in the ' + (q === 2 ? 'half' : 'quarter') + '. Buzzer beater chance.', 'period');
    }

    // ---- the last seconds of the shot clock
    var dead = late && am > 20;   // the game is gone: nothing but your own milestones is worth stopping for
    if (sh <= 5.5 && sh >= 4 && clk > sh + 1.5 && !P.late) {
      P.late = 1;
      if (!ours && !dead && D._ready('clockD')) return D._make('clockD', '5 ON THE SHOT CLOCK', H === man ? 'You\'re guarding ' + man.name + ' for the last 5 seconds of the shot clock.' : 'You\'re on defense for the last 5 seconds of the shot clock.');
      if (ours && !dead && H === me && D._ready('clockO')) return D._make('clockO', '5 ON THE SHOT CLOCK', 'The ball\'s in your hands with 5 to shoot.');
    }
    if (clk < 14) return null;
    if (ours && !set && off.stage === 'push' && H === me && !P.push) {
      P.push = 1;
      if (D._ready('fast')) return D._make('fast', 'FAST BREAK', 'You\'ve got the ball on the break.');
    }
    // ---- the play is about to start: is this trip worth playing?
    if (!set || P.set || sh < 7) return null;
    P.set = 1;
    if (!ours) {
      var hs = man ? D.hot(man) : 0;
      if (man && hs >= 3 && !dead && off.target === man && D._ready('star')) return D._make('star', 'HE\'S HOT', man.name + ' has made ' + hs + ' straight, and he\'s your man.');
      return null;
    }
    var L = me.line, r = D.run, tens = [], m10 = [20, 30, 40, 50, 60].filter(function (x) { return L.pts < x && x - L.pts <= 3; })[0], i;
    if (mar <= 0 && mar >= -3 && (q > 1 || M.score[0] + M.score[1] > 16) && D._ready('lead'))
      return D._make('lead', mar === -3 ? 'TIE IT UP' : 'TAKE THE LEAD', mar === -3 ? 'You\'re down 3. A three ties it.' : (mar ? 'You\'re down ' + -mar + '. ' : 'It\'s tied. ') + 'Your team has a shot to take the lead.');
    if (r.team === 1 && r.pts >= 8 && am <= 20 && D._ready('runThem')) return D._make('runThem', 'STOP THE RUN', 'They\'re on ' + an(r.pts) + '-0 run. Your team needs a bucket.');
    if (m10 && !D.miles['p' + m10] && D._ready('mile')) { D.miles['p' + m10] = 1; return D._make('mile', m10 + ' POINTS', 'You\'re ' + (m10 - L.pts) + (m10 - L.pts === 1 ? ' point' : ' points') + ' away from ' + m10 + '.'); }
    [['pts', 'point'], ['reb', 'rebound'], ['ast', 'assist']].forEach(function (x) { if (L[x[0]] >= 10) tens.push(x); });
    if (L.ast === 9 && tens.length && !D.miles.ast) {
      if (D._ready('mile')) { D.miles.ast = 1; i = tens.length + 1; return D._make('mile', i > 2 ? 'TRIPLE-DOUBLE' : 'DOUBLE-DOUBLE', 'One more assist and you have a ' + (i > 2 ? 'triple' : 'double') + '-double.'); }
    }
    if (dead) return null;
    if (D.hot(me) >= 3 && (H === me || off.target === me) && D._ready('hot')) return D._make('hot', 'YOU\'RE HOT', 'You\'ve made ' + D.hot(me) + ' straight. This one\'s for you.');
    if (r.team === 0 && r.pts >= 9 && am <= 20 && D._ready('runUs')) return D._make('runUs', 'KEEP IT GOING', 'Your team is on ' + an(r.pts) + '-0 run. Keep it going.');
    if ((H === me || off.target === me) && d) {
      if (me.hIn - d.hIn >= 4 && D._ready('mismatch')) return D._make('mismatch', 'MISMATCH', d.name + ' is on you, and you\'ve got ' + Math.round(me.hIn - d.hIn) + ' inches on him.');
      if (me.spd - d.spd >= 12 && D._ready('mismatch')) return D._make('mismatch', 'MISMATCH', d.name + ' is on you, and he can\'t keep up with your speed.');
      if (off.target === me && D._ready('play')) return D._make('play', 'PLAY FOR YOU', 'Coach called this one for you' + (off.callName && !/motion/i.test(off.callName) ? ': ' + off.callName : '') + '.');
    }
    return null;
  };
  function an(n) { return (n === 8 || n === 11 || n === 18 ? 'an ' : 'a ') + n; }

  // ---- you hopped in: follow the moment until it's over
  DP.begin = function (mo) {
    var M = this.M, L = M.me.line;
    this.cur = { mo: mo, team: M.off ? M.off.team : 0, q: M.quarter, ft: M.ftS, sc: M.score.slice(), pts: L.pts, ast: L.ast, stl: L.stl, blk: L.blk, reb: L.reb };
    return this.cur;
  };
  // null while it's on, or why it's over: 'poss' | 'ft' | 'period' | 'final'
  DP.over = function () {
    var M = this.M, C = this.cur; if (!C) return 'poss';
    if (M.phase === 'final' || M.done) return 'final';
    if (M.phase === 'break' || M.quarter !== C.q) return 'period';
    if (C.mo.until === 'period') return null;
    var ftMe = M.phase === 'ft' && M.ftS && M.ftS.by === M.me;
    if (C.mo.until === 'ft') return ftMe ? null : 'ft';
    if (M._pendingInbound || (M.off && M.off.team !== C.team)) return 'poss';
    if (M.phase === 'ft' && !ftMe) return 'poss';
    return null;
  };
  // what came of it: { good, text, sub }
  DP.finish = function () {
    var M = this.M, C = this.cur, L = M.me.line; if (!C) return null;
    this.cur = null; this.lastT = this.elapsed();
    var us = M.score[0] - C.sc[0], them = M.score[1] - C.sc[1], pts = L.pts - C.pts, off = C.team === 0, mar = M.score[0] - M.score[1], good, text;
    if (C.mo.until === 'period') {
      good = M.phase === 'final' || M.quarter > 4 ? mar > 0 || (mar === 0 && C.mo.mar < 0) : us >= them && us > 0;
      text = M.phase === 'final' ? (mar > 0 ? 'YOU WON THE GAME' : 'YOU LOST THE GAME') : us > them ? 'YOU OUTSCORED THEM ' + us + '-' + them : us === them ? 'EVEN, ' + us + '-' + them : 'THEY OUTSCORED YOU ' + them + '-' + us;
      if (us === 0 && them === 0 && M.phase !== 'final') { text = off ? 'NO GOOD' : 'STOP!'; good = !off; }
    } else if (off) {
      good = us > 0;
      text = pts > 0 ? 'YOU SCORED ' + pts : us > 0 && L.ast > C.ast ? 'YOUR ASSIST' : us > 0 ? 'YOUR TEAM SCORED' : 'NO BASKET';
    } else {
      good = them === 0;
      text = L.stl > C.stl ? 'YOU STOLE IT' : L.blk > C.blk ? 'YOU BLOCKED IT' : them === 0 ? 'STOP!' : 'THEY SCORED ' + them;
    }
    var R = { kind: C.mo.kind, tag: C.mo.tag, good: !!good, text: text, sub: standing(mar) + ', ' + Math.max(M.score[0], M.score[1]) + '-' + Math.min(M.score[0], M.score[1]), pts: pts, us: us, them: them, q: C.mo.q, clock: C.mo.clock };
    if (mar === 0) R.sub = 'Tied at ' + M.score[0];
    this.log.push(R);
    return R;
  };
  DP.skip = function (mo) { this.skipped = (this.skipped || 0) + 1; this.lastT = mo.el; };
  // for the final screen
  DP.summary = function () {
    var g = this.log; return { n: g.length, asked: g.length + (this.skipped || 0), good: g.filter(function (r) { return r.good; }).length, pts: g.reduce(function (s, r) { return s + r.pts; }, 0),
      list: g.map(function (r) { return { tag: r.tag, good: r.good, text: r.text, q: r.q, clock: Math.round(r.clock) }; }) };
  };

  // ------------------------------------------------------------------ the plays, read off the engine's events
  // Every trip down the floor becomes one play the board can show: what it was, who did it and where. No DOM here either.
  var TYPE = {
    three: { label: 'THREE', c: '#2f7dff' }, mid: { label: 'MID RANGE', c: '#a35cff' }, paint: { label: 'PAINT', c: '#ff3447' },
    ft: { label: 'FREE THROW', c: '#2fd16b' }, miss: { label: 'MISS', c: '#9a9fb5' }, turn: { label: 'TURNOVER', c: '#ffbe1a' }
  };
  function full(p) { return (p && p.pl && p.pl.name) || (p && p.name) || ''; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function ord(q) { return q > 5 ? 'OVERTIME ' + (q - 4) : q > 4 ? 'OVERTIME' : ['', '1ST QUARTER', '1ST HALF', '3RD QUARTER', '4TH QUARTER'][q]; }
  function Reader(M) { this.M = M; this.q = []; this.shot = null; this.ft = null; this.mar = 0; }
  var RP = Reader.prototype;
  RP.reset = function () { this.q.length = 0; this.shot = null; this.ft = null; this.mar = this.M.score[0] - this.M.score[1]; };
  RP.find = function (name, team) { return this.M.teams[team].p.filter(function (p) { return p.name === name; })[0] || null; };
  RP._push = function (type, tag, head, text, p, team, at) {
    var M = this.M, mar = M.score[0] - M.score[1], was = this.mar; this.mar = mar;
    var P = { type: type, tag: tag, head: head, text: text, p: p, team: team, me: !!(p && p.isMe), x: at ? at.x : null, z: at ? at.z : null, s: M.teams[at && at.team != null ? at.team : team].s, from: !!(at && at.from),
      score: M.score.slice(), quarter: M.quarter, clock: M.clock, ot: M.quarter > 4, flip: mar !== was && (mar === 0 || (mar > 0) !== (was > 0)) };
    // the ones worth a longer look: yours, a lead change, a dunk, the end of a period
    P.big = P.me || type === 'end' || (P.flip && Math.abs(was) + Math.abs(mar) > 0 && M.quarter > 1) || /DUNK|AND ONE/.test(head + tag);
    this.q.push(P);
  };
  RP.event = function (t, o) {
    var R = this, M = R.M, S = R.shot, F = R.ft, p, at;
    if (F && t !== 'ftmiss' && t !== 'feed' && !(t === 'score' && o.kind === 'ft')) R._line();
    if (t === 'release') {
      p = R.find(o.who, o.team); if (!p) return; var B = M.ball.shot, ft = Math.max(1, Math.round(o.d * 3.281));
      R.shot = { p: p, team: o.team, x: p.x, z: p.z, ft: ft, three: o.three, kind: o.kind, ast: B && B.ast || null, blk: R.blk || null };
      if (R.blk) { p = R.blk; R.blk = null; R.shot = null; R._push('miss', 'BLOCK', 'BLOCKED', full(p) + ' blocks ' + full(R.find(o.who, o.team)) + '\'s shot.', p, p.team, { x: p.x, z: p.z, team: o.team }); }
    } else if (t === 'block') R.blk = R.find(o.by, o.team);
    else if (t === 'score' && o.kind !== 'ft') {
      R.shot = null; p = R.find(o.who, o.team); if (!p) return; at = S && S.p === p ? { x: S.x, z: S.z, from: true } : { x: p.x, z: p.z, from: true };
      var n = S ? S.ft : 2, type = o.three ? 'three' : o.kind === 'dunk' || o.kind === 'layup' || n <= 9 ? 'paint' : 'mid';
      var what = o.kind === 'dunk' ? (o.poster ? 'poster dunk' : 'dunk') : o.kind === 'layup' ? 'layup' : n + (o.three ? ' foot three' : ' foot jumper');
      R._push(type, o.and1 ? 'AND ONE' : TYPE[type].label, what.toUpperCase(), cap(what) + ' by ' + full(p) + '.' + (S && S.ast ? ' Assist by ' + full(S.ast) + '.' : ''), p, o.team, at);
    } else if (t === 'miss') { if (S) S.miss = true; }
    else if (t === 'rebound') { if (S && S.miss) R._miss(R.find(o.who, o.team), o.off); }
    else if (t === 'score' || t === 'ftmiss') {
      p = o.who ? R.find(o.who, o.team) : M.ftS && M.ftS.by; if (!F) F = R.ft = { p: p, team: o.team, m: 0, n: 0 };
      F.n++; if (t === 'score') F.m++; if (M.ftS && M.ftS.k >= M.ftS.n) R._line();
    } else if (t === 'steal') { p = R.find(o.by, o.team); R.shot = null; if (p) R._push('turn', 'TURNOVER', 'STEAL', full(p) + ' steals it' + (o.on ? ' from ' + full(R.find(o.on, 1 - o.team)) : '') + '.', p, o.team, { x: p.x, z: p.z, team: o.team }); }
    else if (t === 'charge') { p = R.find(o.by, o.team); if (p) R._push('turn', 'TURNOVER', 'CHARGE', full(p) + ' takes the charge' + (o.on ? ' from ' + full(R.find(o.on, 1 - o.team)) : '') + '.', p, o.team, { x: p.x, z: p.z, team: 1 - o.team }); }
    else if (t === 'violation') { p = M.ball.holder && M.ball.holder.team === o.team ? M.ball.holder : M.teams[o.team].p[0]; R.shot = null; R._push('turn', 'TURNOVER', 'SHOT CLOCK', 'Shot clock violation. The defense never gave up a look.', p, o.team, { x: p.x, z: p.z }); }
    else if (t === 'buzzer') {
      if (R.endQ === M.quarter && !o.final) return; R.endQ = M.quarter;
      if (S) { if (S.miss) R._miss(null); else R.shot = null; }
      var a = M.score[0], b = M.score[1], w = a >= b ? 0 : 1, top = M.teams[w].p.slice().sort(function (x, y) { return y.line.pts - x.line.pts; })[0];
      R._push('end', o.final ? 'FINAL' : 'BUZZER', o.final ? 'FINAL' : 'END OF ' + ord(M.quarter), (a === b ? 'Tied at ' + a + '. ' : '') + full(top) + ' has ' + top.line.pts + ' points.', top, w, null);
    }
  };
  RP._miss = function (reb, off) {
    var S = this.shot; this.shot = null; var what = S.kind === 'layup' || S.kind === 'dunk' ? S.kind : S.ft + (S.three ? ' foot three' : ' foot jumper');
    this._push('miss', 'MISS', S.three ? 'MISSED THREE' : S.kind === 'layup' ? 'MISSED LAYUP' : S.kind === 'dunk' ? 'MISSED DUNK' : 'MISSED JUMPER', cap(what) + ' by ' + full(S.p) + ' is no good.' + (reb ? (off ? ' Offensive rebound by ' : ' Rebound by ') + full(reb) + '.' : ''), S.p, S.team, { x: S.x, z: S.z });
  };
  RP._line = function () {
    var F = this.ft, M = this.M; this.ft = null; if (!F || !F.p) return; var s = M.teams[F.team].s;
    this._push(F.m ? 'ft' : 'miss', F.m ? 'FREE THROW' : 'MISS', F.n === 1 ? (F.m ? 'FREE THROW GOOD' : 'MISSED FREE THROW') : F.m + ' OF ' + F.n + ' AT THE LINE', full(F.p) + (F.n === 1 ? (F.m ? ' makes the free throw.' : ' misses the free throw.') : F.m === F.n ? ' makes ' + (F.n === 2 ? 'both' : 'all ' + F.n) + ' free throws.' : F.m ? ' makes ' + F.m + ' of ' + F.n + ' free throws.' : ' misses ' + (F.n === 2 ? 'both' : 'all ' + F.n) + '.'), F.p, F.team, { x: s * (HX - 4.2), z: 0 });
  };

  // ------------------------------------------------------------------ the screen while the game sims (Shine's reference photo)
  // The arena from high on the sideline with nobody on the floor, a giant board in the colours of the team that made the
  // play, a mark on the floor for each play, a legend, the controls, and the broadcast bar with a ticker under it.
  // new View({ M, D, my, opp, home, tag, rec: [us, them], logo(t), head(player, team, isMe), ticker() -> [html], esc, scene(fn, ...), canvas(), act(what) })
  //   mount(root) every time the sim comes back; run(dt, ms) every frame: sims to the next play, shows it, holds, goes on.
  //   run returns null, { ask: moment } or 'end'.
  var SPEED = { SLOW: 1.4, NORMAL: 0.62, FAST: 0.26 };   // seconds a play stays up
  function hex(h) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ''), n = parseInt(m ? m[1] : 'ff5a4e', 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function mix(a, b, k) { a = hex(a); b = hex(b); return '#' + a.map(function (v, i) { return ('0' + Math.round(v + (b[i] - v) * k).toString(16)).slice(-2); }).join(''); }
  function lum(h) { h = hex(h); return 0.299 * h[0] + 0.587 * h[1] + 0.114 * h[2]; }
  function gap(a, b) { a = hex(a); b = hex(b); return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); }
  // a flat w x h box laid onto four points of the page (the CSS matrix for it)
  function quadCSS(w, h, q) {
    var x0 = q[0][0], y0 = q[0][1], x1 = q[1][0], y1 = q[1][1], x2 = q[2][0], y2 = q[2][1], x3 = q[3][0], y3 = q[3][1];
    var dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, D = dx1 * dy2 - dx2 * dy1 || 1e-6;
    var g = (dx3 * dy2 - dx2 * dy3) / D, k = (dx1 * dy3 - dx3 * dy1) / D;
    var m = [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
    return 'matrix3d(' + m.map(function (v) { return +v.toFixed(7); }).join(',') + ')';
  }

  var PX = 30;   // the board is drawn at 30 px a metre
  function View(o) {
    this.o = o; this.M = o.M; this.D = o.D; this.R = new Reader(o.M); this.hold = 0; this.t = 0; this.shown = 0; this.hud = {}; this.sp = SPEED[o.speed] ? o.speed : 'NORMAL'; this.tk = -1; this.tkT = 0;
    // on the light bar a team's colour has to be dark enough to read, and the two apart from each other
    var read = function (t) { var c = lum(t.primary) > 150 && lum(t.secondary) < 150 ? t.secondary : t.primary; return lum(c) > 150 ? mix(c, '#0a0918', 0.5) : c; };
    this.ca = read(o.my); this.cb = read(o.opp); if (gap(this.ca, this.cb) < 90) this.cb = '#2a2838';
    this.from = { clock: o.M.clock, quarter: o.M.quarter }; this.now = { score: o.M.score.slice(), quarter: o.M.quarter, clock: o.M.clock };
  }
  var VP = View.prototype;
  VP.mount = function (root) {
    var o = this.o, e = o.esc, self = this;
    var side = function (t, i, c) {
      var pan = '<div class="mo-lg" style="background:' + mix(t.primary, '#0a0918', 0.15) + '"><img src="' + o.logo(t) + '" alt=""></div>', ab = '<div class="mo-ab"><span><b>' + e(t.abbr) + '</b><small>' + e(o.rec[i]) + '</small></span><i class="mo-fl" id="mo-fl' + i + '">' + '<u></u><u></u><u></u><u></u><u></u>' + '</i></div>', sc = '<b class="mo-n" id="mo-s' + i + '" style="color:' + c + '">0</b>', dot = '<i class="mo-dot" id="mo-d' + i + '"></i>';
      return i ? sc + dot + ab + pan : pan + ab + dot + sc;
    };
    root.innerHTML = '<div class="mo">' +
      '<div class="mo-board" id="mo-bd"></div>' +
      '<div class="mo-mk"><b>' + e(o.tag) + '</b><span>SIM</span></div>' +
      '<div class="mo-leg">' + Object.keys(TYPE).map(function (k) { return '<div><i style="background:' + TYPE[k].c + '"></i>' + TYPE[k].label + '</div>'; }).join('') + '</div>' +
      '<div class="mo-low"><button class="mo-hop" data-mo="hop" id="mo-hop"></button><div class="mo-ctl"><button data-mo="next"><i>&#10005;</i>Next Play</button><button data-mo="speed"><i>&#9633;</i><span id="mo-spd"></span></button><button data-mo="options"><i>&#9675;</i>Options</button></div>' +
      '<div class="mo-bar"><div class="mo-r1">' + side(o.my, 0, this.ca) + '<em>x</em>' + side(o.opp, 1, this.cb) + '</div>' +
      '<div class="mo-r2"><div class="mo-ck"><span id="mo-q"></span><b id="mo-clk"></b><u id="mo-sc"></u></div><div class="mo-sit" id="mo-sit"></div></div>' +
      '<div class="mo-tk" id="mo-tk"></div></div></div>' +
      '<div class="mo-res" id="mo-res"></div><div class="mo-ask" id="mo-ask"></div></div>';
    this.root = root.firstChild; this.q = {}; this.hud = {};
    ['bd', 'spd', 'hop', 's0', 's1', 'd0', 'd1', 'fl0', 'fl1', 'q', 'clk', 'sc', 'sit', 'tk', 'res', 'ask'].forEach(function (k) { self.q[k] = self.root.querySelector('#mo-' + k); });
    this.root.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-mo]'), a = b && b.getAttribute('data-mo');
      if (self.res) { if (a === 'yes' || a === 'no') { var r = self.res; self.res = null; r(a === 'yes'); } else if (a === 'options') o.act(a); return; }
      if (!b) { if (!ev.target.closest || !ev.target.closest('.mo-low')) self.next(); return; }   // a tap on the arena is NEXT PLAY too
      if (a === 'next') self.next();
      else if (a === 'speed') { var L = Object.keys(SPEED); self.sp = L[(L.indexOf(self.sp) + 1) % L.length]; self._spd(); }
      else if (a === 'hop') { self.D.want = !self.D.want; self.hold = 0; self._spd(); }
      o.act(a);
    });
    o.scene('simView', { side: this.side || 1 });
    if (this.last) this._board(this.last, true); else this._board({ type: 'open', tag: 'TIP OFF', head: o.my.abbr + ' VS ' + o.opp.abbr, text: o.home ? e(o.my.name) + ' host the ' + e(o.opp.name) + '.' : e(o.my.name) + ' visit the ' + e(o.opp.name) + '.', p: this.M.me, team: 0, me: true }, true);
    if (!this.last) this.hold = 1.4;
    this.now = { score: this.M.score.slice(), quarter: this.M.quarter, clock: this.M.clock }; this.from = this.now; this.shown = 9;
    this._spd(); this._tick(true); this.draw(0);
  };
  VP._spd = function () { if (this.q.spd) this.q.spd.textContent = 'Speed: ' + this.sp.charAt(0) + this.sp.slice(1).toLowerCase(); if (this.q.hop) { this.q.hop.classList.toggle('on', !!this.D.want); this.q.hop.textContent = this.D.want ? 'NEXT TRIP...' : 'HOP IN NOW'; } };
  VP.next = function () { this.hold = 0; };
  VP.event = function (t, o) { this.R.event(t, o); if (t === 'end') this.ended = true; };
  // sims to the next play and shows it. ms = how long the engine may work this frame
  VP.run = function (dt, ms) {
    var V = this, M = V.M, R = V.R;
    V.t += dt; V.shown += dt; V.draw(dt);
    if (V.askOn) return null;
    V.hold -= dt; if (V.hold > 0) return null;
    if (R.q.length) { V._play(R.q.shift()); return null; }
    if (V.pend) { var mo = V.pend; V.pend = null; return { ask: mo }; }
    if (V.ended) return 'end';
    var t0 = V.clockNow();
    do { for (var i = 0; i < 24; i++) { M.tick(1 / 60); if (V.ended || M.done) { V.ended = true; break; } var m = V.D.tick(); if (m) { V.pend = m; break; } if (R.q.length) break; } } while (i >= 24 && V.clockNow() - t0 < (ms || 10));
    if (R.q.length) V._play(R.q.shift());
    return null;
  };
  VP.clockNow = function () { return typeof performance !== 'undefined' ? performance.now() : Date.now(); };
  VP._play = function (P) {
    var V = this, o = V.o, first = V.now;
    V.last = P; V.from = first; V.now = P; V.shown = 0; V.hold = SPEED[V.sp] * (P.type === 'end' ? 2.4 : P.big ? 1.6 : 1); if (V.D.want) V.hold = Math.min(V.hold, 0.2);
    if (P.x != null) { V.side = P.s; o.scene('simView', { side: P.s }); o.scene('simMark', { x: P.x, z: P.z, s: P.s, from: P.from, color: (TYPE[P.type] || TYPE.miss).c }); }
    else o.scene('simMark', null);
    V._board(P); o.play(P);
  };
  VP._board = function (P, still) {
    var V = this, o = V.o, e = o.esc, t = P.team === 0 ? o.my : o.opp, b = V.q.bd; if (!b) return;
    var c = (TYPE[P.type] || {}).c || '#ffd23f', base = lum(t.primary) > 120 && t.secondary && lum(t.secondary) < 120 ? t.secondary : t.primary, pl = P.p && P.p.pl || {}, long = P.head.length > 13;
    b.style.background = 'linear-gradient(100deg,' + mix(base, '#07060f', 0.78) + ' 0%,' + mix(base, '#07060f', 0.52) + ' 50%,' + mix(t.primary, '#07060f', 0.12) + ' 100%)';
    b.innerHTML = '<div class="mo-in' + (still ? '' : ' go') + '"><img class="mo-gh" src="' + o.logo(t) + '" alt=""><img class="mo-bl" src="' + o.logo(t) + '" alt="">' + (P.p ? '<img class="mo-pf" src="' + o.head(pl, P.team, !!P.p.isMe) + '" alt="">' : '') +
      '<div class="mo-tx"><b class="mo-tag" style="background:' + c + ';color:' + (lum(c) > 130 ? '#14122b' : '#fff') + '">' + e(P.tag) + '</b><h3' + (long ? ' class="sm"' : '') + '>' + e(P.head) + '</h3><p>' + e(P.text) + '</p></div>' +
      (P.p ? '<div class="mo-who"><b>' + e(full(P.p)) + '</b><span>' + e(pl.pos || pl.position || P.p.pos || '') + ' | #' + (pl.number != null ? pl.number : 0) + '</span></div>' : '') + '</div>';
  };
  VP._tick = function (now) {
    var V = this, L = V.o.ticker ? V.o.ticker() : []; if (!L.length || !V.q.tk) return;
    V.tk = (V.tk + 1) % L.length; V.tkT = 0; V.q.tk.innerHTML = '<div' + (now ? '' : ' class="in"') + '>' + L[V.tk] + '</div>';
  };
  VP.draw = function (dt) {
    var V = this, M = V.M, h = V.hud, o = V.o, N = V.now, F = V.from; if (!V.root) return;
    var set = function (k, v) { if (h[k] === v) return; var was = h[k]; h[k] = v; var el = V.q[k]; if (el) { el.textContent = v; if (was != null && (k === 's0' || k === 's1')) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } } };
    var tog = function (k, on) { if (h['t' + k] !== on) { h['t' + k] = on; V.q[k].classList.toggle('on', on); } };
    set('s0', String(N.score[0])); set('s1', String(N.score[1]));
    var k = clamp(V.shown / 0.3, 0, 1), clk = F.quarter === N.quarter && F.clock >= N.clock ? F.clock + (N.clock - F.clock) * k : N.clock;   // the clock runs down to the play
    set('q', M.phase === 'final' ? 'FINAL' : N.quarter > 4 ? qName(N.quarter) : ['', '1st', '2nd', '3rd', '4th'][N.quarter]); set('clk', M.phase === 'final' ? '' : mmss(clk));
    var sh = M.shotOn && M.clock > M.shot ? Math.ceil(Math.max(0, M.shot)) : 24; set('sc', M.phase === 'final' ? '' : ':' + ('0' + sh).slice(-2));
    var ps = M.off ? M.off.team : -1; tog('d0', ps === 0); tog('d1', ps === 1);
    [0, 1].forEach(function (i) { var f = Math.min(5, M.fouls ? M.fouls[i] : 0); if (h['f' + i] !== f) { h['f' + i] = f; [].forEach.call(V.q['fl' + i].children, function (u, j) { u.className = j < f ? 'x' : ''; }); } });
    var mar = N.score[0] - N.score[1], r = V.D.run; set('sit', r.pts >= 8 ? (r.team ? o.opp : o.my).abbr + ' ' + r.pts + '-0 RUN' : mar ? (mar > 0 ? o.my : o.opp).abbr + ' BY ' + Math.abs(mar) : 'TIED');
    V.tkT += dt; if (V.tkT > 4.2) V._tick();
    // the board is laid onto the arena, wherever the camera has it this frame
    var Q = o.scene('simQuad'), cv = o.canvas(); if (!Q || !cv) return;
    var bx = V.box; if (!bx || V.t - bx.t > 0.5 || !dt) { var a = V.root.getBoundingClientRect(), c = cv.getBoundingClientRect(); bx = V.box = { t: V.t, x: c.left - a.left, y: c.top - a.top, w: c.width, h: c.height }; }
    var W = Math.round(Q.w * PX), H = Math.round(Q.h * PX); if (h.bw !== W || h.bh !== H) { h.bw = W; h.bh = H; V.q.bd.style.width = W + 'px'; V.q.bd.style.height = H + 'px'; V.q.bd.classList.toggle('wide', W / H > 2.4); }
    V.q.bd.style.transform = quadCSS(W, H, Q.q.map(function (p) { return [bx.x + p.x * bx.w, bx.y + p.y * bx.h]; }));
  };
  // the question. Resolves true (hop in) or false (let it sim)
  VP.ask = function (mo) {
    var V = this, e = V.o.esc; V.askOn = true; V.root.classList.add('asking'); V._spd();
    var M = V.M, H = M.ball.holder, me = M.me;
    V.last = { type: 'mo', tag: 'MOMENT', head: mo.tag, text: mo.text, p: me, team: 0, me: true };
    V._board(V.last); V.from = V.now = { score: M.score.slice(), quarter: M.quarter, clock: M.clock }; V.draw(0);
    var s = me && M.off ? M.teams[M.off.team].s : 1; V.side = s; V.o.scene('simView', { side: s }); if (H) V.o.scene('simMark', { x: H.x, z: H.z, s: s, color: '#ffd23f' });
    var sit = mo.mar === 0 ? 'TIED' : (mo.mar > 0 ? 'UP ' : 'DOWN ') + Math.abs(mo.mar);
    V.q.ask.innerHTML = '<div class="mo-card' + (mo.off ? '' : ' def') + '"><p>' + e(mo.text) + '</p>' +
      '<div class="mo-facts"><span>' + qName(mo.q) + ' ' + mmss(mo.clock) + '</span><span>' + sit + '</span>' + (mo.shot != null ? '<span>' + Math.ceil(mo.shot) + ' TO SHOOT</span>' : '') + '</div>' +
      '<div class="mo-hp">HOP IN?</div><div class="mo-btns"><button class="btn" data-mo="no">LET IT SIM</button><button class="btn gold" data-mo="yes">HOP IN</button></div></div>';
    void V.q.ask.offsetWidth; V.q.ask.classList.add('on');
    return new Promise(function (r) { V.res = r; }).then(function (yes) { V.askOn = false; if (V.q.ask) V.q.ask.classList.remove('on'); if (V.root) V.root.classList.remove('asking'); return yes; });
  };
  // back from a moment: what came of it goes up on the board
  VP.result = function (r) {
    if (!r) return; var V = this, M = V.M;
    V.R.reset(); V.last = { type: r.good ? 'ft' : 'paint', tag: r.good ? 'YOUR MOMENT' : 'YOUR MOMENT', head: r.text, text: r.sub + '.', p: M.me, team: 0, me: true };
    V._board(V.last); V.hold = 1.9; V.shown = 9;
  };

  // the card on the final screen
  function card(sm, esc) {
    if (!sm || !sm.asked) return '';
    return '<div class="card mo-sum"><small class="pg-def-h">YOUR MOMENTS <b>' + sm.n + ' OF ' + sm.asked + ' PLAYED</b></small>' + (sm.list.length ? '<ul>' + sm.list.slice(-6).map(function (r) { return '<li class="' + (r.good ? 'up' : 'dn') + '"><i>' + qName(r.q) + ' ' + mmss(r.clock) + '</i><b>' + esc(r.tag) + '</b><span>' + esc(r.text) + '</span></li>'; }).join('') + '</ul>' : '<p class="dim">You let them all sim.</p>') + '</div>';
  }

  var Moments = { Director: Director, Reader: Reader, View: View, TYPE: TYPE, card: card, KIND: KIND, mmss: mmss, qName: qName, HX: HX, clamp: clamp };
  HR.Moments = Moments;
  if (typeof module !== 'undefined' && module.exports) module.exports = Moments;
})();
