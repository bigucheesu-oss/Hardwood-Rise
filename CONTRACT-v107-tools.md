# v107: Athleticism, IQ and Build (tools.js, HR.Tools)

Shine: "weve made build and iq and athleticism much more important but now its time for those to actually be things ... give a
reason a scout would pick a player with good athleticism".

Every player, college and pro, has three traits from 25 to 99.

| Trait | Stored | Runs | What it is worth |
| --- | --- | --- | --- |
| Athleticism | `p.ath`, a gift | layup, dunk, perimeter D, steal, block | How far past (or short of) the projection he can go. Speed, finishing at the rim, contests. Fades first |
| IQ | `p.iq`, learned | pass, dribble, mid, three, free throw | How fast he develops, shot choice, turnovers, reading fakes and lanes. Ages better |
| Build | from height, wingspan and weight for his position | inside, rebound, interior D | Contact, free throws, the paint, a little ceiling |

Rules
- Everything is measured from *par*, the usual value for his OVR and age (`Tools.off`), so the league as a whole does not move.
- A player with no stored value gets one from his own ratings, body and id. Nothing draws from a random stream, so old saves keep
  their people. `sim.load` fills old saves, `College.wake` fills old classes.
- `trueTop = pot + potX*0.5 + Tools.upside`: scouts see `pot`; Athleticism moves the truth by up to 4.5 either way.
- `Tools.pull` tilts growth and decline toward the ratings a trait runs. `Tools.learn` is IQ on development. `Tools.savvy` is aging.
- Live games read `p.gift` ({ ath, iq, build }, -1..1 against par). Sim games use the same offsets, by team and by man.
- College screens show grades only, never numbers. Pro cards show both. The Commissioner's editor sets Athleticism and IQ.

Tests: `tests/tools.js [seed] [summers]` (league, growth, sim), `tests/tools-live.js [summers] [games] [even|ath|iq|build] [first]`
(whole live games, the same five men with one trait at 90 and at 35). `tests/dynamite-race.js` and `tests/blocks.js` have re-picked
seeds, since the sim's numbers moved.
