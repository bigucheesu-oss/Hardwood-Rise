# v76: overalls are easier at the top (Shine: "make overalls easier", "so a 93 is like 97")

Nobody in the league ever read 95+: the formula only gives a 99 to a player with 6 to 8 ratings at 90+ and nothing under 70.
Instead of building such players, the top of the scale is stretched. The same ratings now read higher past 85:

| before | 85 | 86 | 88 | 90 | 91 | 92 | 93 | 94 |
|--------|----|----|----|----|----|----|----|----|
| now    | 85 | 87 | 90 | 93 | 94 | 96 | 97 | 99 |

Below 85 nothing moves. No rating of any player changed (a fresh league has the same 421 players, skill for skill).

**Two scales, one rule** (sim.js, next to `ovrFor`):
- `ovrFor(attrs, pos)` is the OVR everybody sees. `p.ovr` and `p.pot` hold it. Your own OVR (`ovr(p)`, `buildOvr`) is stretched
  the same way, so you and the league stay comparable; you read 99 a little before the build is finished (old meter 94).
- `ovrBase(attrs, pos)` is the formula's own number. Everything that was tuned on it still runs on it:
  targets given to `genPlayer` / `developAttrs` / `scaleAttrs` / `growTo` / `genProspect`, the yearly growth and decline
  steps and their ceilings (`agePlayer`, `potGrowth`), team strength (`computeRating`, `usRating`), the market
  (`frontoffice.js baseValue`, `projBase`) and the coaching brain's usage (`coach.js ovrOf`).
- `ovrUp(b)` / `ovrDown(o)` convert a number (not rounded). `OVR_TOP` 84.5, `OVR_TOP_K` 1.5.
- **New code:** show `p.ovr`; for maths that was balanced on the old numbers (pay, strength, usage, growth) use
  `ovrBase(p.attrs, p.pos)` or `ovrDown(p.ovr)`. Constants above 85 in generation code are base numbers.
- The commissioner types the OVR he sees (`cmCreate`, `cmSetOvr` convert).

**Saves** (`st.ovrModel`, `upgradeOvrModel` on load): every stored OVR is read again from the ratings; numbers kept without
ratings (retired players, last draft's picks, `p.pot`) are converted. Runs once.

**Measured** (six generated leagues, 26 seasons each, seasons 9 on): on the base scale the league is where it was
(90+ players 10.6 a season, 85+ 36). On the new scale about 4 players read 95+ each season, 1 or 2 read 97+, the best
player reads 95 to 99, and a 99 shows up in about 1 season in 10. `tests/ovr-scale.js` guards it.
