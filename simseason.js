// One-time (Dec 2026): Shine asked to reset the save and start from a career with a full regular season already simulated,
// to see the new stats. Runs once per browser (flag below), keeps the player's name, number, position, look and origin.
(function () {
  var FLAG = 'hr_simseason_v4';   // v3: re-run once after the scoring + defence balance fixes
  try {
    return;   // v39 (Shine): one-time job, long done. A browser that forgets storage ran it on every open, so it is off.
    if (localStorage.getItem(FLAG)) return;
    var S = window.HR && window.HR.Sim;
    if (!S) return;
    var old = S.load(), p = old && old.player, o = { name: 'Shine', number: 23, position: 'SG' };
    if (p) { o.name = p.name; o.number = p.number; o.position = p.position; o.look = p.look; o.origin = p.origin; }
    var st = S.newCareer(o);
    // every game but the last: the hub stays open to browse the stats, and the final game is yours to play
    var left = function () { return st.schedule.filter(function (g) { return !g.played; }).length; };
    for (var i = 0; i < 60 && st.phase === 'regular' && left() > 1 && S.nextGame(st); i++) { st.player.energy = 100; S.startGame(st).simToEnd(); }
    st.player.energy = 100;
    S.save(st);
    localStorage.setItem(FLAG, '1');
  } catch (e) { if (window.console) console.warn('season sim failed', e); }
})();
