// v128 the jumpshot: node tests/jumpshot.js [summers ahead] [games]. Every jumper, fade and free throw of whole computer games.
// He is always drawn in the moment he is really in (on the floor, in the air, down again), nothing in it ever jumps or runs
// backwards, the ball starts from his hand, a shot on the run is drawn as one, and let go early or late it still goes all the way
// through. Then the pictures: every size of man from every side, each one a small step from the last. Today's league and rosters
// from seasons ahead, and the three-point contest.
'use strict';
const path = require('path'), root = path.join(__dirname, '..'), assert = require('node:assert/strict'), hy = Math.hypot, DT = 1 / 60;
const db = new Map(); global.localStorage = { getItem: k => db.get(k) || null, setItem: (k, v) => db.set(k, v), removeItem: k => db.delete(k) };
global.window = global; global.HR = {}; global.ImageData = function (d, w, h) { this.data = d; this.width = w; this.height = h; };
for (const f of ['tools', 'impact', 'sim', 'tendencies', 'coach', 'dribble', 'dribbleai', 'match', 'contest', 'sprites']) require(root + '/' + f + '.js');
const S = HR.Sim, Match = HR.Match, Coach = HR.Coach, AHEAD = process.argv[2] != null ? +process.argv[2] : 5, GAMES = +process.argv[3] || 8, clone = x => JSON.parse(JSON.stringify(x));
const L = S.cmNew({ seed: 33, noSave: true }), now = clone(L.league.teams);
for (let y = 0; y < AHEAD; y++) { for (let i = 0; i < 400 && L.phase !== 'offseason'; i++) S.cmNight(L, { noSave: true, autoEnd: true }); S.cmOffseason(L); }
const five = t => ['PG', 'SG', 'SF', 'PF', 'C'].map((pos, i) => clone(t.roster.find(p => p.pos === pos) || t.roster[i]));

// one man's shot, a tick at a time
function step(r, q, y, rel, ft) {
  assert(q, 'a jumper nobody is drawing'); if (r.q) { const a = q.tl - r.q.tl, b = q.ta - r.q.ta; assert(a >= -1e-9 && b >= -1e-9, 'it ran backwards'); assert(a < 0.075, 'his legs jumped ' + a); assert(b < 0.13, 'his arms jumped ' + b); assert(q.run === r.q.run && q.first === r.q.first && q.back === r.q.back, 'he changed his mind in the air'); if (q.face && r.q.face) { const d = Math.acos(Math.min(1, q.face[0] * r.q.face[0] + q.face[1] * r.q.face[1])); assert(d < 0.42, 'he spun round in one step ' + d); } }
  assert.equal(!!q.ball, !rel, 'the ball is in two places'); assert.equal(!!q.ft, !!ft);
  if (!ft && y > 0.05) assert(q.tl > 0.23 && q.tl < 0.8, 'standing in the air ' + q.tl); if (!ft && q.tl > 0.32 && q.tl < 0.68) assert(y > 0.05, 'in the air on the floor ' + q.tl);
  r.q = q; r.top = Math.max(r.top || 0, y);
}
function games(name, T) {
  const N = { set: 0, run: 0, fade: 0, ft: 0 }, runs = [];
  for (let n = 0; n < GAMES; n++) {
    let seed = n * 977 + 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, live = new Map();
    const m = new Match({ us: five(T[(n * 5) % T.length]), them: five(T[(n * 5 + 3) % T.length]), coach: Coach, qlen: 120, rnd, onEvent() {} });
    for (let i = 0; i < 200000 && !m.done; i++) {
      m.tick(DT);
      m.all.forEach(p => {
        const A = p.act, ft = A && A.type === 'ft', on = A && (ft || (A.type === 'shot' && A.kind === 'jumper' && !A.hook)) && !p.tq;
        if (!on) { if (!A || (A.type !== 'shot' && A.type !== 'ft' && A.type !== 'pump')) assert(!p.jq || !A, 'still shooting'); live.delete(p); return; }
        if (!p.jq && !live.has(p)) return;   // (he only just started: the drawing comes with the next step)
        let r = live.get(p); if (!r || r.A !== A) { r = { A }; live.set(p, r); N[ft ? 'ft' : A.fade ? 'fade' : A.mom > 2.5 ? 'run' : 'set']++; if (!ft && A.mom > 2.5) runs.push(p.jq); }
        step(r, p.jq, p.y, A.rel, ft); const b = m.ball.shot;
        if (A.rel && !r.off && b && b.by === p) { r.off = b.off; assert(b.off && hy(...b.off) < 0.75, 'the ball starts too far from his hand ' + b.off); }
      });
    }
    assert(m.done, 'the game never finished');
  }
  console.log(name, JSON.stringify(N), 'on the run: floor covered in the plant', (runs.reduce((t, q) => t + q.run, 0) / runs.length).toFixed(2), 'leg lengths');
  assert(N.set > GAMES && N.run > GAMES / 2 && N.fade && N.ft); assert(runs.every(q => q.go && q.run > 0.5), 'a shot on the run drawn standing still');
}
if (process.argv[2] == null || !AHEAD) games('today', now); if (AHEAD) games('+' + AHEAD + ' summers', L.league.teams);

// the three-point contest shoots the same shot
{
  const T = L.league.teams, field = T.slice(0, 8).map((t, i) => { const p = clone(five(t)[1]); return Object.assign({ id: 'c' + i, name: p.name, isMe: i === 0, a: p.a, look: p.look, hIn: p.look.heightIn, team: t, kit: { primary: '#333', secondary: '#fff', number: 1 } }, p, { isMe: i === 0 }); });
  let seed = 5; const c = new HR.Contest({ field, rnd: () => (seed = (seed * 16807) % 2147483647) / 2147483647 }), live = new Map(); c.auto = true; let shots = 0, far = 0;
  for (let i = 0; i < 60000 && !c.done && shots < 60; i++) {
    if (c._pending) c.next(); else c.tick(DT);
    c.players.forEach(p => { const A = c.turn && c.turn.p === p && c.turn.A; if (!p.jq) return; let r = live.get(p); if (!r || r.A !== A) { r = { A }; live.set(p, r); shots++; } step(r, p.jq, p.y, !p.jq.ball); assert(p.jq.run === 0); });
  }
  console.log('contest', shots, 'shots'); assert(shots >= 60, 'nobody shot');
}

// let go early, on time, late and never, and a man with no meter
for (const up of [0.24]) for (const out of [0.4, 0.52, 0.62]) for (const go of [up, 0.3, out, out + 0.25]) {
  const p = { y: 0, vy: 0, hIn: 78 }, J = {}, r = {}; let rel = false, t = 0, end = 0;
  while (t < 1.4) { t += DT; if (t >= up && !J.lift) { J.lift = 1; p.vy = 5.2; } if (p.y > 0 || p.vy > 0) { p.vy -= 20 * DT; p.y = Math.max(0, p.y + p.vy * DT); if (!p.y) p.vy = 0; } if (t >= go) rel = true; const o = Object.assign({}, Match.jumpClock(p, J, { t, up, out, rel, g: 20 }, DT)); step(r, o, p.y, rel); if (o.ta >= 0.52 && !end) end = t; }
  assert(end - go < 0.12, 'his arm never finished it: ' + [go, end]); assert(r.q.tl > 1.2 && r.q.ta > 1, 'he never came out of it ' + JSON.stringify(r.q));
}

// the pictures
const sp = HR.Sprites, H = Math.PI / 2, T = L.league.teams, men = []; T.forEach(t => t.roster.forEach(p => { if (p.look) men.push(p.look); })); men.sort((a, b) => a.heightIn - b.heightIn);
const kit = { primary: '#3a2a7a', secondary: '#ffd23f', number: 7 }, cast = [0, 0.25, 0.5, 0.75, 1].map(k => men[Math.floor(k * (men.length - 1))]); let made = 0, worst = 0, ms = 0;
const kinds = [{}, { run: 1.1, go: H, drib: 1, first: 1 }, { run: 0.9, go: -2, drib: -1 }, { run: 1.3, go: 0.3, drib: 1 }, { run: 0.7, go: 3 }, { back: 1, drib: 1 }, { ft: 1 }], warn = console.warn; console.warn = (...a) => { throw new Error(a.join(' ')); };
for (const look of cast) for (const k of kinds) for (const [v, face, fl] of [['b', 0], ['b', -0.8], ['f', Math.PI], ['s', H, 1], ['s', -H, -1]]) {
  let last = null; const t0 = performance.now();
  for (let i = 0; i <= 79; i++) {
    const t = i / 60, c = sp.jumper(look, kit, Object.assign({ tl: t, ta: t, run: 0, go: 0, face, fl, drib: 0, first: 0, ball: t < 0.52 ? 1 : 0 }, k), v); assert(c && c.w && isFinite(c.near), 'no picture'); made++;
    const d = c.img.data; let n = 0, diff = 0, edge = 0; for (let j = 0; j < d.length; j += 4) { const a = d[j + 3] ? d[j] << 16 | d[j + 1] << 8 | d[j + 2] : -1; if (a >= 0) { n++; const x = (j / 4) % c.w; if (x === 0 || x === c.w - 1 || j < c.w * 4) edge++; } if (last && a !== last[j / 4]) diff++; }
    assert(n > 560, "half a man: " + [n, look.heightIn, v, t.toFixed(2), JSON.stringify(k)]); assert(!edge, 'cut off at the edge of the picture: ' + [look.heightIn, v, t.toFixed(2), JSON.stringify(k)]);
    if (last) worst = Math.max(worst, diff / n); last = Array.from({ length: d.length / 4 }, (_, j) => d[j * 4 + 3] ? d[j * 4] << 16 | d[j * 4 + 1] << 8 | d[j * 4 + 2] : -1);
  }
  ms += performance.now() - t0;
}
// v133 his head stays the same distance from his jersey through the whole shot (a pixel under standing still, as when he dribbles): no long neck, no hunch
{
  global.document = { createElement() { const c = { getContext: () => ({ createImageData: (w, h) => new ImageData(new Uint8ClampedArray(w * h * 4), w, h), putImageData(i) { c.img = i; }, drawImage() {}, clearRect() {} }) }; return c; } };
  const nape = im => {   // from the middle of the back up over his collar: how many rows until the headband
    const d = im.data, at = (x, y) => y < 0 ? -1 : d[(y * im.width + x) * 4 + 3] ? d[(y * im.width + x) * 4] << 16 | d[(y * im.width + x) * 4 + 1] << 8 | d[(y * im.width + x) * 4 + 2] : -1;
    let top = 1e9, xs = []; for (let y = 0; y < im.height && top === 1e9; y++) { const r = []; for (let x = 0; x < im.width; x++) if (at(x, y) === 0xff00ff) r.push(x); if (r.length > 1) { top = y; xs = r; } }
    const cx = (xs[0] + xs[xs.length - 1]) >> 1; for (let n = 0; n < 40; n++) for (let x = cx - 5; x <= cx + 5; x++) { const v = at(x, top - n), g = v >> 8 & 255; if (v >= 0 && g > (v >> 16) + 60 && g > (v & 255) + 60) return n; } return 99;
  };
  const k2 = { primary: '#ff00ff', secondary: '#101010', number: '' };
  for (const l0 of cast) {
    const look = Object.assign({}, l0, { headband: '#00ff00', hair: 'buzz', gear: null }), c0 = sp.player(look, k2, 'idle@b', 0), n0 = nape(c0.img || c0); assert(n0 < 20, 'no headband to measure from');
    for (const run of [0, 1]) for (let i = 0; i <= 79; i++) { const c = sp.jumper(look, k2, { tl: i / 60, ta: i / 60, run, go: H, face: run ? 0.6 * Math.max(0, 1 - i / 28) : 0, fl: 1, drib: 0, first: 1, ball: i < 31 ? 1 : 0, back: 0 }, 'b'), n = nape(c.img); assert(n === n0 - 1, 'his head moved on his shoulders: ' + [look.heightIn, i, run, n, n0]); }
  }
}
console.warn = warn; console.log(made, 'pictures of', cast.map(l => l.heightIn).join('/'), 'inches | biggest step', worst.toFixed(2), 'of him |', (ms / made).toFixed(2), 'ms each'); assert(worst < 1.1, 'a picture that jumps');
console.log('Jumpshot checks passed');
